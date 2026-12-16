#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_DIR"

DRY_RUN=false
FORCE_BUILD=false
NOTES_FILE=""

usage() {
  cat << 'EOF'
使い方: ./dev/release.sh [オプション]

オプション:
  --build              viewer.html の再ビルドから実行する（既定は --skip-build で ZIP のみ確認/作成）
  --notes-file <path>  リリースノートに使う Markdown ファイル（既定: dev/RELEASE_NOTES.md があれば使用）
  --dry-run            push・タグ作成・GitHub Release 作成を実行せず手順のみ表示
  -h, --help           このヘルプを表示
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build)
      FORCE_BUILD=true
      shift
      ;;
    --notes-file)
      if [[ $# -lt 2 ]]; then
        echo "エラー: --notes-file にはファイルパスを指定してください。" >&2
        exit 1
      fi
      NOTES_FILE="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "エラー: 不明なオプションです: $1" >&2
      usage
      exit 1
      ;;
  esac
done

for cmd in jj git gh python3; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "エラー: '$cmd' コマンドが見つかりません。" >&2
    exit 1
  fi
done

VERSION="$(python3 -c 'import re, pathlib; m = re.search(r"^APP_VERSION\s*=\s*[\x22\x27]([^\x22\x27]+)[\x22\x27]", pathlib.Path("dev/build_viewer.py").read_text(encoding="utf-8"), re.M); assert m; print(m.group(1))')"

TAG="v${VERSION}"
ZIP_PATH="dist/mf-viewer-${TAG}.zip"

if [[ -z "$NOTES_FILE" && -s "dev/RELEASE_NOTES.md" ]]; then
  NOTES_FILE="dev/RELEASE_NOTES.md"
fi

echo "=== MF Viewer リリース実行 (${TAG}) ==="
echo "リポジトリ: ${REPO_DIR}"
echo "配布ZIP:    ${ZIP_PATH}"
if [[ -n "$NOTES_FILE" ]]; then
  echo "ノート:     ${NOTES_FILE}"
else
  echo "ノート:     (GitHub 自動生成 --generate-notes)"
fi

# 未コミット変更の確認
if ! jj diff --quiet >/dev/null 2>&1; then
  echo "エラー: 未コミットの変更があります。先に jj commit してから実行してください。" >&2
  jj status
  exit 1
fi

# GitHub CLI 認証確認
if [[ "$DRY_RUN" == false ]]; then
  if ! gh auth status >/dev/null 2>&1; then
    echo "エラー: GitHub CLI (gh) が未認証です。先に 'gh auth login' を実行してください。" >&2
    exit 1
  fi
fi

# 1. ZIP パッケージ作成
if [[ "$FORCE_BUILD" == true ]]; then
  echo "[1/4] viewer.html 再ビルド＆配布 ZIP 作成中..."
  if [[ "$DRY_RUN" == true ]]; then
    echo "[dry-run] python3 dev/build_dist.py"
  else
    python3 dev/build_dist.py
  fi
elif [[ ! -f "$ZIP_PATH" ]]; then
  echo "[1/4] 配布 ZIP が未作成のため作成します..."
  if [[ "$DRY_RUN" == true ]]; then
    echo "[dry-run] python3 dev/build_dist.py --skip-build"
  else
    python3 dev/build_dist.py --skip-build
  fi
else
  echo "[1/4] 既存の配布 ZIP を使用します: ${ZIP_PATH}"
fi

# 2. main ブックマークを GitHub へ push
echo "[2/4] main ブックマークを GitHub へ push 中..."
if [[ "$DRY_RUN" == true ]]; then
  echo "[dry-run] jj git push --bookmark main"
else
  jj git push --bookmark main
fi

# 3. タグ作成と push
echo "[3/4] タグ ${TAG} の確認・push 中..."
MAIN_REV="$(git rev-parse main)"
if git rev-parse -q --verify "refs/tags/${TAG}" >/dev/null 2>&1; then
  TAG_REV="$(git rev-parse "refs/tags/${TAG}^{commit}")"
  if [[ "$TAG_REV" != "$MAIN_REV" ]]; then
    echo "エラー: 既存タグ ${TAG} (${TAG_REV}) が現在の main (${MAIN_REV}) と一致しません。" >&2
    exit 1
  fi
  echo "タグ ${TAG} は既に main に存在するため作成をスキップします。"
else
  if [[ "$DRY_RUN" == true ]]; then
    echo "[dry-run] git tag ${TAG} main"
  else
    git tag "$TAG" main
  fi
fi

if [[ "$DRY_RUN" == true ]]; then
  echo "[dry-run] git push origin ${TAG}"
else
  git push origin "$TAG"
fi

# 4. GitHub Release 作成
echo "[4/4] GitHub Release (${TAG}) を作成中..."
if [[ "$DRY_RUN" == true ]]; then
  if [[ -n "$NOTES_FILE" ]]; then
    echo "[dry-run] gh release create ${TAG} ${ZIP_PATH} --title ${TAG} --notes-file ${NOTES_FILE}"
  else
    echo "[dry-run] gh release create ${TAG} ${ZIP_PATH} --title ${TAG} --generate-notes"
  fi
else
  if gh release view "$TAG" >/dev/null 2>&1; then
    echo "GitHub Release ${TAG} は既に存在します。"
  elif [[ -n "$NOTES_FILE" ]]; then
    gh release create "$TAG" "$ZIP_PATH" --title "$TAG" --notes-file "$NOTES_FILE"
  else
    gh release create "$TAG" "$ZIP_PATH" --title "$TAG" --generate-notes
  fi
fi

echo "完了: ${TAG} のリリース処理が終了しました。"
