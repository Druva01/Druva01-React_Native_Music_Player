export const getUserFacingErrorMessage = (
  error: unknown,
  fallback: string = 'Something went wrong. Please try again.'
) => {
  if (!(error instanceof Error)) {
    return fallback;
  }

  const message = error.message.toLowerCase();

  if (
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('network error')
  ) {
    return 'No internet connection right now. Please try again when you are back online.';
  }

  if (message.includes('timeout')) {
    return 'The request took too long. Please try again.';
  }

  if (message.includes('request failed: 404')) {
    return 'That item is no longer available.';
  }

  if (message.includes('request failed: 429')) {
    return 'Too many requests at once. Please wait a moment and try again.';
  }

  if (message.includes('request failed: 5')) {
    return 'The music service is having trouble right now. Please try again shortly.';
  }

  return fallback;
};
