import http from 'node:http';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

// 1. 让原生 Node.js 支持直接 import '.yaml' 文件（与 Cloudflare Worker 100% 兼容）
registerHooks({
    load(url, context, nextLoad) {
        if (url.endsWith('.yaml') || url.endsWith('.yml')) {
            const content = fs.readFileSync(new URL(url), 'utf8');
            return {
                format: 'module',
                shortCircuit: true,
                source: `export default ${JSON.stringify(content)};`
            };
        }
        return nextLoad(url, context);
    }
});

// 2. 加载你的 worker.js 核心逻辑
const { default: worker } = await import('./src/worker.js');

const PORT = process.env.PORT || 8787;
const HOST = process.env.HOST || '127.0.0.1';

const server = http.createServer(async (req, res) => {
    try {
        const protocol = req.headers['x-forwarded-proto'] || 'http';
        const host = req.headers.host || `${HOST}:${PORT}`;
        const fullUrl = new URL(req.url, `${protocol}://${host}`);

        // 3. 订阅转换请求桥接
        const webReq = new Request(fullUrl.toString(), {
            method: req.method,
            headers: req.headers
        });

        const webRes = await worker.fetch(webReq, process.env);

        res.statusCode = webRes.status;
        webRes.headers.forEach((val, key) => {
            res.setHeader(key, val);
        });

        const bodyText = await webRes.text();
        res.end(bodyText);
    } catch (err) {
        console.error('Server Internal Error:', err);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(`服务器内部错误: ${err.message}`);
    }
});

server.listen(PORT, HOST, () => {
    console.log(`🚀 Sublink Server listening on http://${HOST}:${PORT}`);
});