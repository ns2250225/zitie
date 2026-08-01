# syntax=docker/dockerfile:1
FROM node:22-alpine AS builder

WORKDIR /app

# npm 与 pnpm 均使用国内镜像；固定 pnpm 版本保证构建可复现。
RUN npm config set registry https://registry.npmmirror.com \
    && npm install --global pnpm@11.9.0 --registry=https://registry.npmmirror.com \
    && pnpm config set registry https://registry.npmmirror.com

COPY package.json pnpm-lock.yaml ./
# 本项目依赖均为前端库和预构建字体，不需要执行第三方 postinstall 脚本。
# 显式禁用脚本可避免 pnpm 11 因 core-js 未获交互批准而以状态码 1 退出。
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY . .
RUN pnpm run build

FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
