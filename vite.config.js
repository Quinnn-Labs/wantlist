import { defineConfig, loadEnv } from 'vite'
import { DEFAULT_BASE_URL, STORAGE_ORIGIN } from 'interlude-sdk'

// The site is static, so its security headers ship as a Cloudflare Pages
// _headers file. The API address comes from the SDK, never written out here.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const api = env.VITE_INTERLUDE_BASE_URL || DEFAULT_BASE_URL
  // Cloudflare injects its Web Analytics beacon on this zone; it loads a
  // script from static.cloudflareinsights.com and reports to
  // cloudflareinsights.com.
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://static.cloudflareinsights.com",
    // Photos upload straight to Interlude's storage, and their public links
    // redirect there; both addresses come from the SDK.
    `connect-src 'self' ${api} ${STORAGE_ORIGIN} https://cloudflareinsights.com`,
    `img-src 'self' data: blob: ${api} ${STORAGE_ORIGIN}`,
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ')

  return {
    plugins: [{
      name: 'pages-headers',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: '_headers',
          source: [
            '/*',
            `  Content-Security-Policy: ${csp}`,
            '  X-Content-Type-Options: nosniff',
            '  Referrer-Policy: strict-origin-when-cross-origin',
            '',
          ].join('\n'),
        })
      },
    }],
  }
})
