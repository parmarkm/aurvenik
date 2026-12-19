// A display name is copied into every account view. Keep credentials out at both entry points.
export function hasCredential(name: string) {
  const text = name.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_-]+/g, ' ')
  return /\b(?:pin|pass ?(?:word|code|phrase)|secret|api key|access token|login|credentials?|otp|cvv|mpin|ifsc|upi id|bank account (?:number|no)|one time password)(?:\b|(?=\d))/i.test(text)
    || /\S+@\S+/.test(text)
}
