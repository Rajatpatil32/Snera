import API from './api';

export async function submitEnquiry(details, remember) {
  try {
    // Start before switching apps. A small form body avoids a cross-origin preflight.
    const response = await fetch(API.getUri({ url: '/enquiries' }), {
      signal: typeof AbortSignal !== 'undefined' ? AbortSignal.timeout?.(20000) : undefined,
      method: 'POST', keepalive: true, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', body: new URLSearchParams({ ...details, website: '' }),
    });
    if (!response.ok) return false;
    const data = await response.json();
    if (data?.ok && data.reminderToken) remember?.(data.reminderToken);
    return data?.ok === true;
  } catch {
    return false;
  }
}
