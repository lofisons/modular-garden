// The few words the parts say by themselves, in the page's language: Spanish,
// or English where <html lang="en">. What an app names, it names itself.
export const say = (es: string, en: string) => (typeof document !== "undefined" && document.documentElement.lang.startsWith("en") ? en : es);
