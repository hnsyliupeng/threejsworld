#!/usr/bin/env python3
"""threejsworld 本地服务器：静态文件 + 缺失路径回退。
- /v/... 或 /(zh/)?brown/... 深层链接 -> v/index.html（上游 3D 观看器外壳）
- 其他非文件路径 -> 根 index.html（本站中文拆解应用，哈希路由）
用法： python3 serve.py [端口]   然后打开 http://127.0.0.1:8000/
"""
import http.server
import os
import re
import socketserver
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
VIEWER_RE = re.compile(r"^/v(?:/|$)|^/(?:zh/)?brown(?:/|$)|^/zh(?:/|$)|^/about(?:/|$)")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def translate_path(self, path):
        # 去掉查询串后先按真实文件解析
        clean = path.split('?')[0].split('#')[0]
        candidate = super().translate_path(clean)
        if os.path.isfile(candidate):
            return candidate
        # 目录默认页交给 SimpleHTTPRequestHandler 的默认逻辑：若目录存在，返回它（会再走 index）
        if os.path.isdir(candidate) and os.path.isfile(os.path.join(candidate, 'index.html')):
            return candidate
        if VIEWER_RE.match(clean):
            return os.path.join(ROOT, 'v', 'index.html')
        return os.path.join(ROOT, 'index.html')

    def log_message(self, fmt, *args):
        sys.stderr.write("[%s] %s\n" % (self.log_date_time_string(), fmt % args))


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    with socketserver.ThreadingTCPServer(('0.0.0.0', port), Handler) as httpd:
        print(f"Serving {ROOT} at http://0.0.0.0:{port}/  (Ctrl+C 停止)", flush=True)
        httpd.serve_forever()
