import API from './api';

export async function submitEnquiry(details) {
  try {
    // Start before switching apps. A small form body avoids a cross-origin preflight.
    const response = await fetch(API.getUri({ url: '/enquiries' }), {
      signal: typeof AbortSignal !== 'undefined' ? AbortSignal.timeout?.(20000) : undefined,
      method: 'POST', keepalive: true, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', body: new URLSearchParams({ ...details, website: '' }),
    });
    return response.ok && (await response.json())?.ok === true;
  } catch {
    return false;
  }
}
