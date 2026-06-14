const MIN_NODE_MAJOR = 18;

const [major] = process.versions.node.split(".").map(Number);

if (!Number.isFinite(major) || major < MIN_NODE_MAJOR) {
  // eslint-disable-next-line no-console
  console.error(
    `\nNode.js ${process.version} is not supported.\n` +
      `This project requires Node ${MIN_NODE_MAJOR}+ (recommended: 20 LTS).\n\n` +
      `Upgrade options:\n` +
      `  nvm install 20 && nvm use 20\n` +
      `  brew install node@20 && brew link node@20 --force --overwrite\n`
  );
  process.exit(1);
}
