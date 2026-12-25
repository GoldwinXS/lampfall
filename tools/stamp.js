'use strict';
// node tools/stamp.js : marks every script in index.html with a short print of its contents, so that browsers fetch
// the files that changed and never mix old ones with new. Run it before each push.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), root = path.join(__dirname, '..'), file = path.join(root, 'index.html');
const html = fs.readFileSync(file, 'utf8').replace(/src="(js\/[a-z]+\.js)(\?v=[0-9a-f]*)?"/g, (m, f) => `src="${f}?v=${createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 8)}"`);
fs.writeFileSync(file, html);
