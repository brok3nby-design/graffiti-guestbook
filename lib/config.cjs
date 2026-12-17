'use strict';
const defaults = '';
function publicConfig(env = {}) {
  const embedOrigins = [...new Set(String(env.GRAFFITI_EMBED_ORIGINS ?? defaults).split(',').map(s => s.trim()).filter(Boolean).map(value => {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || !/^[a-z0-9.\[\]:-]+$/i.test(url.host) || url.username || url.password || url.search || url.hash || url.pathname !== '/' || (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) throw new Error('Embed sites must be exact HTTPS origins (HTTP is allowed for localhost).');
    return url.origin;
  }))];
  return {
    title: String(env.GRAFFITI_TITLE || 'Graffiti').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48) || 'Graffiti',
    accent: /^#[0-9a-f]{6}$/i.test(env.GRAFFITI_ACCENT || '') ? env.GRAFFITI_ACCENT : '#c1f888',
    embedOrigins,
  };
}
function contentSecurityPolicy(config) {
  return "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'" + (config.embedOrigins.length ? ' ' + config.embedOrigins.join(' ') : '');
}
module.exports = { publicConfig, contentSecurityPolicy };
