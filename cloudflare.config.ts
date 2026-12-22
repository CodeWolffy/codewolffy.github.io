// Build-only configuration for Astro's Cloudflare Workers adapter (@astrojs/cloudflare v15+).
// The deploy-facing Cloudflare Pages configuration remains in wrangler.toml.
export default {
  worker: {
    name: 'codewolffy-astro-build',
    compatibilityDate: '2026-10-12',
    compatibilityFlags: ['nodejs_compat'],
  },
};
