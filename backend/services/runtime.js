// The VPS loads production settings through systemd credentials in vps.cjs.
// Node can still be run directly with a local .env outside that service.
module.exports.isVps = process.env.NODE_ENV === 'production' && Boolean(process.env.CREDENTIALS_DIRECTORY);
