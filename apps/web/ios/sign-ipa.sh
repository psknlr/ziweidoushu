#!/bin/bash
# 用 Apple 签名证书(.p12)与描述文件(.mobileprovision)为「紫析」签名,产出可安装的 IPA。
# 只能在 macOS 上运行(依赖 security / codesign);CI 的签名步骤与本机手动签名共用这一个脚本。
#
# 用法:
#   P12_PASSWORD='证书口令' ./sign-ipa.sh --in <App.app | 未签名.ipa> --p12 <证书.p12> \
#       --profile <描述文件.mobileprovision> --out <已签名.ipa>
#   未设置 P12_PASSWORD 时会提示输入(不回显)。
#
# 做了什么:临时钥匙串导入证书 → 从描述文件取权限(entitlements)与 Bundle ID →
#   写入 embedded.mobileprovision → 先签内嵌框架、再签 App → codesign 校验 → 打包 IPA。
#   Bundle ID 以描述文件为准;通配描述文件(TEAMID.*)则保留工程的 com.ziwei.workbench。
set -euo pipefail
# SIGN_TRACE=1:逐条打印执行的命令(排查卡在哪一步;口令不会出现在命令行之外的输出里)
step() { [ "${SIGN_TRACE:-}" = 1 ] && echo "· $*" >&2 || true; }

usage() {
  sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

IN='' P12='' PROFILE='' OUT=''
while [ $# -gt 0 ]; do
  case "$1" in
    --in) IN="${2:-}"; shift 2 ;;
    --p12) P12="${2:-}"; shift 2 ;;
    --profile) PROFILE="${2:-}"; shift 2 ;;
    --out) OUT="${2:-}"; shift 2 ;;
    *) usage ;;
  esac
done
[ -n "$IN" ] && [ -n "$P12" ] && [ -n "$PROFILE" ] && [ -n "$OUT" ] || usage
[ "$(uname)" = Darwin ] || { echo "需要在 macOS 上运行(依赖 security / codesign)。" >&2; exit 1; }
for f in "$IN" "$P12" "$PROFILE"; do
  [ -e "$f" ] || { echo "找不到:$f" >&2; exit 1; }
done
if [ -z "${P12_PASSWORD+x}" ]; then
  read -r -s -p "p12 口令: " P12_PASSWORD
  echo
fi

WORK="$(mktemp -d)"
KEYCHAIN="$WORK/zixi-signing.keychain-db"
KEYCHAIN_PASSWORD="$(uuidgen)"
cleanup() {
  # delete-keychain 会同时把它从搜索列表里移除
  security delete-keychain "$KEYCHAIN" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

# ---- 取出 .app ----
step "unpack"
mkdir -p "$WORK/Payload"
case "$IN" in
  *.ipa) unzip -q "$IN" -d "$WORK" ;;
  *.app | *.app/) cp -R "$IN" "$WORK/Payload/" ;;
  *) echo "--in 需要 .app 或 .ipa" >&2; exit 1 ;;
esac
APP="$(find "$WORK/Payload" -maxdepth 1 -name '*.app' -print -quit)"
[ -n "$APP" ] && [ -d "$APP" ] || { echo "包里找不到 .app" >&2; exit 1; }

# ---- 证书 → 临时钥匙串 ----
step "keychain: create"
security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
security set-keychain-settings -lut 21600 "$KEYCHAIN"
security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
step "keychain: import p12"
security import "$P12" -P "$P12_PASSWORD" -A -t cert -f pkcs12 -k "$KEYCHAIN" >/dev/null
step "keychain: partition list"
security set-key-partition-list -S apple-tool:,apple: -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN" >/dev/null
step "keychain: search list"
# shellcheck disable=SC2046
security list-keychains -d user -s "$KEYCHAIN" $(security list-keychains -d user | tr -d '"')

# 用证书的 SHA-1 指定签名身份(不依赖证书名称)
step "identity: find"
IDENTITY_LINE="$(security find-identity -p codesigning "$KEYCHAIN" | awk '/^ *[0-9]+\) / { print; exit }')"
IDENTITY="$(printf '%s\n' "$IDENTITY_LINE" | awk '{ print $2 }')"
IDENTITY_NAME="$(printf '%s\n' "$IDENTITY_LINE" | awk -F'"' '{ print $2 }')"
[ -n "$IDENTITY" ] || { echo ".p12 里没有可用于代码签名的证书(需包含私钥)。" >&2; exit 1; }

# ---- 描述文件 → 权限与 Bundle ID ----
step "profile: decode"
security cms -D -i "$PROFILE" > "$WORK/profile.plist" 2>/dev/null \
  || /usr/bin/openssl smime -inform der -verify -noverify -in "$PROFILE" -out "$WORK/profile.plist" 2>/dev/null \
  || { echo "无法解析描述文件:$PROFILE" >&2; exit 1; }
PB=/usr/libexec/PlistBuddy
"$PB" -x -c 'Print :Entitlements' "$WORK/profile.plist" > "$WORK/entitlements.plist"
APP_ID="$("$PB" -c 'Print :Entitlements:application-identifier' "$WORK/profile.plist")"
TEAM_PREFIX="${APP_ID%%.*}"
PROFILE_BUNDLE="${APP_ID#*.}"
PROFILE_NAME="$("$PB" -c 'Print :Name' "$WORK/profile.plist" 2>/dev/null || echo '?')"
PROFILE_EXPIRES="$("$PB" -c 'Print :ExpirationDate' "$WORK/profile.plist" 2>/dev/null || echo '?')"

if [[ "$PROFILE_BUNDLE" == *"*"* ]]; then
  # 通配描述文件:保留工程 Bundle ID,把权限里的通配 app id 换成具体值
  BUNDLE_ID="$("$PB" -c 'Print :CFBundleIdentifier' "$APP/Info.plist")"
  "$PB" -c "Set :application-identifier ${TEAM_PREFIX}.${BUNDLE_ID}" "$WORK/entitlements.plist"
else
  BUNDLE_ID="$PROFILE_BUNDLE"
  "$PB" -c "Set :CFBundleIdentifier ${BUNDLE_ID}" "$APP/Info.plist"
fi

# 描述文件里应包含这张证书,否则签得上、装不上(只提示,不中断)
CERT_IN_PROFILE=no
i=0
while CERT_B64="$(plutil -extract "DeveloperCertificates.$i" raw -o - "$WORK/profile.plist" 2>/dev/null)"; do
  SHA="$(printf '%s' "$CERT_B64" | base64 -D 2>/dev/null | /usr/bin/openssl sha1 2>/dev/null | awk '{ print toupper($NF) }')"
  if [ "$SHA" = "$IDENTITY" ]; then CERT_IN_PROFILE=yes; break; fi
  i=$((i + 1))
done

echo "签名身份:${IDENTITY_NAME:-$IDENTITY}"
echo "描述文件:${PROFILE_NAME}(到期 ${PROFILE_EXPIRES})"
echo "Bundle ID:${BUNDLE_ID}(团队 ${TEAM_PREFIX})"
if [ "$CERT_IN_PROFILE" != yes ]; then
  echo "警告:描述文件里没有找到这张证书 —— 这样签出的包设备会拒绝安装,请确认证书与描述文件配套。" >&2
fi

# ---- 签名:先内嵌框架,再 App ----
step "codesign: sign"
cp "$PROFILE" "$APP/embedded.mobileprovision"
rm -rf "$APP/_CodeSignature"
if [ -d "$APP/Frameworks" ]; then
  find "$APP/Frameworks" -maxdepth 1 \( -name '*.framework' -o -name '*.dylib' \) -print0 |
    while IFS= read -r -d '' item; do
      codesign --force --sign "$IDENTITY" --keychain "$KEYCHAIN" "$item"
    done
fi
codesign --force --sign "$IDENTITY" --keychain "$KEYCHAIN" --entitlements "$WORK/entitlements.plist" "$APP"

step "codesign: verify"
if ! codesign --verify --deep --strict --verbose=2 "$APP"; then
  # 自签名的测试证书链不到 Apple 根证书,校验必然报不受信任;仅在显式允许时放行
  if [ "${SIGN_ALLOW_UNTRUSTED:-}" = 1 ]; then
    echo "codesign 校验未通过(已按 SIGN_ALLOW_UNTRUSTED=1 放行,仅用于流水线自检)。" >&2
  else
    echo "codesign 校验失败。" >&2
    exit 1
  fi
fi

# ---- 打包 ----
step "package"
mkdir -p "$(dirname "$OUT")"
OUT_ABS="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
rm -f "$OUT_ABS"
(cd "$WORK" && zip -qry "$OUT_ABS" Payload)
echo "已生成:$OUT_ABS"
