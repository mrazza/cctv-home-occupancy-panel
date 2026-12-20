import { defineEventHandler, proxyRequest, createError } from 'h3'

const EXACT_ALLOWED_PATHS = new Set([
  '/status',
  '/events',
  '/reset',
  '/adjust',
  '/frame',
  '/near_misses',
  '/stats',
  '/config',
  '/health'
])

const PREFIX_ALLOWED_PATHS = [
  '/snapshot/',
  '/clip/',
  '/near_miss/',
  '/near_misses/',
  '/stream/'
]

export interface ActiveStream {
  controller: AbortController
  destroy: () => void
}

export const activeStreams = new Set<ActiveStream>()

export function closeActiveStreams(): void {
  for (const stream of activeStreams) {
    stream.destroy()
  }
  activeStreams.clear()
}

process.on('SIGTERM', closeActiveStreams)
process.on('SIGINT', closeActiveStreams)

function isAllowedApiPath(pathname: string): boolean {
  return EXACT_ALLOWED_PATHS.has(pathname) || PREFIX_ALLOWED_PATHS.some(prefix => pathname.startsWith(prefix))
}

export default defineEventHandler(async (event) => {
  let config: { apiBaseUrl: string; apiToken?: string }
  try {
    const runtimeConfigFn = (globalThis as any).useRuntimeConfig ?? useRuntimeConfig
    config = runtimeConfigFn()
  } catch {
    config = { apiBaseUrl: 'http://localhost:8000', apiToken: '' }
  }

  // Extract target subpath by removing the '/api' prefix (e.g. '/api/status' -> '/status')
  const subpath = event.path.replace(/^\/api/, '')
  const pathname = subpath.split('?')[0] || ''

  // Reject traversal, encoded traversal, and protocol-relative paths
  if (
    subpath.includes('..') ||
    subpath.includes('\\') ||
    subpath.startsWith('//') ||
    /%2e%2e|%2f|%5c/i.test(pathname)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid API path.'
    })
  }

  if (!isAllowedApiPath(pathname)) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Unknown API endpoint.'
    })
  }

  // Construct target URL safely relative to configured daemon base URL
  const baseUrl = config.apiBaseUrl.endsWith('/') ? config.apiBaseUrl : `${config.apiBaseUrl}/`
  const targetUrl = new URL(subpath.replace(/^\//, ''), baseUrl).toString()

  if (pathname.startsWith('/stream/')) {
    const controller = new AbortController()
    const req = event.node?.req
    const res = event.node?.res
    const onClientClose = () => controller.abort()
    res?.on('close', onClientClose)

    const stream: ActiveStream = {
      controller,
      destroy: () => {
        controller.abort()
        res?.end()
        req?.socket?.destroy()
      }
    }
    activeStreams.add(stream)

    const proxyOpts: Record<string, unknown> = {
      fetchOptions: { signal: controller.signal }
    }
    if (config.apiToken) {
      proxyOpts.headers = { Authorization: `Bearer ${config.apiToken}` }
    }

    try {
      return await proxyRequest(event, targetUrl, proxyOpts)
    } catch (error: unknown) {
      if (controller.signal.aborted) {
        return
      }
      console.error(`[Proxy Error] Failed to forward stream request to ${pathname}:`, error)
      throw createError({
        statusCode: 502,
        statusMessage: 'CCTV Monitoring Daemon is unreachable.'
      })
    } finally {
      activeStreams.delete(stream)
      res?.off('close', onClientClose)
    }
  }

  try {
    if (config.apiToken) {
      return await proxyRequest(event, targetUrl, {
        headers: {
          Authorization: `Bearer ${config.apiToken}`
        }
      })
    }
    return await proxyRequest(event, targetUrl)
  } catch (error: unknown) {
    console.error(`[Proxy Error] Failed to forward request to ${pathname}:`, error)

    throw createError({
      statusCode: 502,
      statusMessage: 'CCTV Monitoring Daemon is unreachable.'
    })
  }
})
