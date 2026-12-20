import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler, { activeStreams, closeActiveStreams } from '../../server/api/[...path]'
import { proxyRequest, createError } from 'h3'

vi.mock('h3', () => {
  return {
    defineEventHandler: (fn: any) => fn,
    proxyRequest: vi.fn(),
    createError: vi.fn((opts: any) => opts)
  }
})

describe('Nitro catch-all API server proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    activeStreams.clear()
    delete (globalThis as any).useRuntimeConfig
  })

  afterEach(() => {
    activeStreams.clear()
    delete (globalThis as any).useRuntimeConfig
  })

  it('correctly proxies allowed exact paths and nested paths', async () => {
    vi.mocked(proxyRequest).mockResolvedValue({ success: true } as any)

    expect(await handler({ path: '/api/status' } as any)).toEqual({ success: true })
    expect(proxyRequest).toHaveBeenCalledWith({ path: '/api/status' }, 'http://localhost:8000/status')

    expect(await handler({ path: '/api/snapshot/crop_123.jpg' } as any)).toEqual({ success: true })
    expect(proxyRequest).toHaveBeenCalledWith(
      { path: '/api/snapshot/crop_123.jpg' },
      'http://localhost:8000/snapshot/crop_123.jpg'
    )

    expect(await handler({ path: '/api/events?limit=10' } as any)).toEqual({ success: true })
    expect(proxyRequest).toHaveBeenCalledWith(
      { path: '/api/events?limit=10' },
      'http://localhost:8000/events?limit=10'
    )
  })

  it('forwards Bearer Authorization header when apiToken is configured and normalizes trailing slash', async () => {
    ;(globalThis as any).useRuntimeConfig = () => ({
      apiBaseUrl: 'http://10.0.0.5:8000/',
      apiToken: 'secret-token'
    })
    vi.mocked(proxyRequest).mockResolvedValue({ ok: true } as any)

    const event = { path: '/api/adjust' } as any
    await handler(event)

    expect(proxyRequest).toHaveBeenCalledWith(event, 'http://10.0.0.5:8000/adjust', {
      headers: { Authorization: 'Bearer secret-token' }
    })
  })

  it('rejects path traversal, encoded traversal, and protocol-relative paths with 400', async () => {
    await expect(handler({ path: '/api/snapshot/../secret' } as any)).rejects.toMatchObject({
      statusCode: 400
    })
    await expect(handler({ path: '/api/clip/foo\\bar' } as any)).rejects.toMatchObject({
      statusCode: 400
    })
    await expect(handler({ path: '/api//evil.com/status' } as any)).rejects.toMatchObject({
      statusCode: 400
    })
    await expect(handler({ path: '/api/snapshot/%2e%2e/secret' } as any)).rejects.toMatchObject({
      statusCode: 400
    })
    await expect(handler({ path: '/api/clip/foo%2fbar' } as any)).rejects.toMatchObject({
      statusCode: 400
    })
    await expect(handler({ path: '/api/near_miss/foo%5cbar' } as any)).rejects.toMatchObject({
      statusCode: 400
    })
    expect(proxyRequest).not.toHaveBeenCalled()
  })

  it('rejects unknown endpoints with 404', async () => {
    await expect(handler({ path: '/api/admin/shutdown' } as any)).rejects.toMatchObject({
      statusCode: 404
    })
    await expect(handler({ path: '/api' } as any)).rejects.toMatchObject({
      statusCode: 404
    })
    expect(proxyRequest).not.toHaveBeenCalled()
  })

  it('handles proxy connection failures by raising sanitized 502 Bad Gateway errors', async () => {
    ;(globalThis as any).useRuntimeConfig = () => ({
      apiBaseUrl: 'http://internal-secret-host:9999',
      apiToken: ''
    })
    const mockEvent = { path: '/api/status' } as any
    vi.mocked(proxyRequest).mockRejectedValue(new Error('Connection refused'))
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    try {
      await expect(handler(mockEvent)).rejects.toMatchObject({
        statusCode: 502,
        statusMessage: 'CCTV Monitoring Daemon is unreachable.'
      })
      expect(createError).toHaveBeenCalledWith({
        statusCode: 502,
        statusMessage: 'CCTV Monitoring Daemon is unreachable.'
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('tracks /stream/events and aborts/destroys cleanly on closeActiveStreams shutdown', async () => {
    const req = { socket: { destroy: vi.fn() } }
    const res = {
      on: vi.fn(),
      off: vi.fn(),
      end: vi.fn()
    }
    const mockEvent = { path: '/api/stream/events', node: { req, res } } as any

    let capturedSignal: AbortSignal | null = null
    vi.mocked(proxyRequest).mockImplementation((_ev, _url, opts: any) => {
      capturedSignal = opts.fetchOptions.signal
      return new Promise((_resolve, reject) => {
        capturedSignal!.addEventListener('abort', () => reject(new Error('aborted')))
      })
    })

    const promise = handler(mockEvent)
    expect(activeStreams.size).toBe(1)

    closeActiveStreams()
    expect(await promise).toBeUndefined()
    expect(capturedSignal!.aborted).toBe(true)
    expect(res.end).toHaveBeenCalledTimes(1)
    expect(req.socket.destroy).toHaveBeenCalledTimes(1)
    expect(res.off).toHaveBeenCalledWith('close', expect.any(Function))
    expect(activeStreams.size).toBe(0)
  })

  it('aborts upstream /stream/events request on response close', async () => {
    let onClose: (() => void) | null = null
    const req = { socket: { destroy: vi.fn() } }
    const res = {
      on: vi.fn((_ev: string, cb: () => void) => { onClose = cb }),
      off: vi.fn(),
      end: vi.fn()
    }
    const mockEvent = { path: '/api/stream/events', node: { req, res } } as any

    let capturedSignal: AbortSignal | null = null
    vi.mocked(proxyRequest).mockImplementation((_ev, _url, opts: any) => {
      capturedSignal = opts.fetchOptions.signal
      return new Promise((_resolve, reject) => {
        capturedSignal!.addEventListener('abort', () => reject(new Error('client closed')))
      })
    })

    const promise = handler(mockEvent)
    onClose!()
    expect(await promise).toBeUndefined()
    expect(capturedSignal!.aborted).toBe(true)
    expect(activeStreams.size).toBe(0)
  })

  it('supports /stream/mjpeg without event.node and forwards Authorization token', async () => {
    ;(globalThis as any).useRuntimeConfig = () => ({
      apiBaseUrl: 'http://localhost:8000',
      apiToken: 'stream-token'
    })
    let capturedOpts: any = null
    vi.mocked(proxyRequest).mockImplementation((_ev, _url, opts: any) => {
      capturedOpts = opts
      return new Promise((_resolve, reject) => {
        opts.fetchOptions.signal.addEventListener('abort', () => reject(new Error('aborted')))
      })
    })

    const promise = handler({ path: '/api/stream/mjpeg?draw_roi=true' } as any)
    expect(capturedOpts.headers).toEqual({ Authorization: 'Bearer stream-token' })
    expect(capturedOpts.fetchOptions.signal.aborted).toBe(false)

    closeActiveStreams()
    expect(await promise).toBeUndefined()
    expect(activeStreams.size).toBe(0)
  })

  it('raises sanitized 502 for non-aborted /stream/* failures', async () => {
    vi.mocked(proxyRequest).mockRejectedValue(new Error('ECONNREFUSED'))
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    try {
      await expect(handler({ path: '/api/stream/events' } as any)).rejects.toMatchObject({
        statusCode: 502,
        statusMessage: 'CCTV Monitoring Daemon is unreachable.'
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
      expect(activeStreams.size).toBe(0)
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})
