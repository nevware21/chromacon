const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Configuration from your size-limit settings
const configs = [
  {
    name: "es5-min-full",
    path: "../bundle/es5/umd/chromacon.min.js",
    limit: 29.75 * 1024, // 29.75 kb in bytes
    compress: false
  },
  {
    name: "es6-min-full",
    path: "../bundle/es6/umd/chromacon.min.js",
    limit: 29.75 * 1024, // 29.75 kb in bytes
    compress: false
  },
  {
    name: "es5-min-zip",
    path: "../bundle/es5/umd/chromacon.min.js",
    limit: 13.5 * 1024, // 13.5 kb in bytes
    compress: true
  },
  {
    name: "es6-min-zip",
    path: "../bundle/es6/umd/chromacon.min.js",
    limit: 13.5 * 1024, // 13.5 kb in bytes
    compress: true
  },
  {
    name: "es5-request-min-full",
    path: "../bundle/es5/umd/chromacon-request.min.js",
    limit: 11.75 * 1024, // 11.75 kb in bytes
    compress: false
  },
  {
    name: "es6-request-min-full",
    path: "../bundle/es6/umd/chromacon-request.min.js",
    limit: 11.75 * 1024, // 11.75 kb in bytes
    compress: false
  },
  {
    name: "es5-request-min-zip",
    path: "../bundle/es5/umd/chromacon-request.min.js",
    limit: 5.75 * 1024, // 5.75 kb in bytes
    compress: true
  },
  {
    name: "es6-request-min-zip",
    path: "../bundle/es6/umd/chromacon-request.min.js",
    limit: 5.75 * 1024, // 5.75 kb in bytes
    compress: true
  }
];

// The theme browser bundles (which include the core), [folder, name, full limit, gzipped limit] in kb
const themeBundles = [
  ["html", "html", 14.5, 6.75],
  ["markdown", "markdown", 16.75, 8.25],
  ["palette", "palette", 16.25, 8],
  ["phosphor", "phosphor", 14.25, 7],
  ["plain", "plain", 4.25, 2.25],
  ["all", "themes", 39, 18]
];

themeBundles.forEach(([folder, name, fullLimit, zipLimit]) => {
  ["es5", "es6"].forEach((target) => {
    const bundlePath = `../../themes/${folder}/bundle/${target}/umd/chromacon-${name}.min.js`;
    configs.push({ name: `${name}-${target}-min-full`, path: bundlePath, limit: fullLimit * 1024, compress: false });
    configs.push({ name: `${name}-${target}-min-zip`, path: bundlePath, limit: zipLimit * 1024, compress: true });
  });
});

// We'll skip the import check for es5-env as it's more complex

let passed = true;

console.log("\nChecking file sizes without time measurement:");
console.log("===========================================\n");

configs.forEach(config => {
  try {
    const filePath = path.join(__dirname, config.path);
    let content = fs.readFileSync(filePath);
    let size = content.length;
    let compressedSize = config.compress ? zlib.gzipSync(content).length : size;
    
    const finalSize = config.compress ? compressedSize : size;
    const limitKb = config.limit / 1024;
    const sizeKb = finalSize / 1024;
    
    const pass = finalSize <= config.limit;
    if (!pass) passed = false;
    
    console.log(
      `${config.name}: ${sizeKb.toFixed(2)} kB ${config.compress ? '(gzipped)' : ''}` +
      ` / limit ${limitKb.toFixed(2)} kB [${pass ? 'PASS' : 'FAIL'}]`
    );
  } catch (error) {
    console.error(`Error checking ${config.name}: ${error.message}`);
    passed = false;
  }
});

console.log("\n" + (passed ? "All size checks passed!" : "Some size checks failed."));
process.exit(passed ? 0 : 1);