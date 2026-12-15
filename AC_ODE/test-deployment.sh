#!/bin/bash
# Test script for deployment setup
# Verifies synk CLI install and optional login before pushing to GitHub

set -e

SYNK_CLI_IMAGE="${SYNK_CLI_IMAGE:-ghcr.io/opendataensemble/synkronus-cli:latest-pre-release}"

echo "=========================================="
echo "Testing Deployment Setup"
echo "=========================================="
echo ""

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}Test 1: Installing synk from ${SYNK_CLI_IMAGE}...${NC}"
TMP_BIN=$(mktemp)
docker pull "$SYNK_CLI_IMAGE"
cid=$(docker create "$SYNK_CLI_IMAGE")
docker cp "$cid:/usr/local/bin/synk" "$TMP_BIN"
docker rm "$cid"
chmod +x "$TMP_BIN"
export PATH="$(dirname "$TMP_BIN"):$PATH"
ln -sf "$TMP_BIN" "$(dirname "$TMP_BIN")/synk"
if synk version; then
  echo -e "${GREEN}✓ synk installed and working${NC}"
else
  echo -e "${RED}✗ synk install failed${NC}"
  exit 1
fi
echo ""

echo -e "${YELLOW}Test 2: synk login help (non-interactive flags)...${NC}"
if synk login --help | grep -q password; then
  echo -e "${GREEN}✓ synk login supports --password for CI${NC}"
else
  echo -e "${RED}✗ synk login --password not available${NC}"
  exit 1
fi
echo ""

if [ -n "$DEV_SYNK_URI" ] && [ -n "$DEV_SYNK_ADMIN" ] && [ -n "$DEV_SYNK_PASSWORD" ]; then
  echo -e "${YELLOW}Test 3: Optional login to ${DEV_SYNK_URI}...${NC}"
  read -p "Continue? (y/n) " -n 1 -r
  echo
  if [[ $REPLY =~ ^[Yy]$ ]]; then
    CONFIG_FILE="$(mktemp).yaml"
    printf 'api:\n  url: %s\n  version: 1.0.0\n' "$DEV_SYNK_URI" > "$CONFIG_FILE"
    if synk --config "$CONFIG_FILE" login -u "$DEV_SYNK_ADMIN" --password "$DEV_SYNK_PASSWORD"; then
      echo -e "${GREEN}✓ Login successful${NC}"
    else
      echo -e "${RED}✗ Login failed${NC}"
      exit 1
    fi
  fi
else
  echo -e "${YELLOW}Test 3: Skipping login (set DEV_SYNK_URI, DEV_SYNK_ADMIN, DEV_SYNK_PASSWORD to test)${NC}"
fi
echo ""

echo "=========================================="
echo -e "${GREEN}Basic tests completed!${NC}"
echo "=========================================="
