// The root config is a source/rehearsal baseline. Production rules are generated
// and migration releases deliberately exclude the undeployed retention jobs.
console.error('Direct Firebase deployment from the repository baseline is disabled. Build and verify a migration release, then use its reviewed deployment overlay. See docs/migrations/production-release-guide.md. The website is published through the committed GitHub Pages migration stage.');
process.exitCode=1;
