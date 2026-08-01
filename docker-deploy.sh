#!/bin/sh
set -eu

IMAGE_NAME="${IMAGE_NAME:-callisheet:latest}"
CONTAINER_NAME="${CONTAINER_NAME:-callisheet}"
PORT="${PORT:-8080}"

echo "[CalliSheet] 构建镜像：${IMAGE_NAME}"
docker build --tag "${IMAGE_NAME}" .

if docker container inspect "${CONTAINER_NAME}" >/dev/null 2>&1; then
  echo "[CalliSheet] 移除旧容器：${CONTAINER_NAME}"
  docker rm --force "${CONTAINER_NAME}"
fi

echo "[CalliSheet] 启动容器：http://localhost:${PORT}"
docker run \
  --detach \
  --name "${CONTAINER_NAME}" \
  --publish "${PORT}:80" \
  --restart unless-stopped \
  "${IMAGE_NAME}"

echo "[CalliSheet] 部署完成"
