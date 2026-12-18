/** Replaces next/navigation so the real screen can run outside Next. */
const router = { push() {}, replace() {}, refresh() {} };
const params = new URLSearchParams();
export const useRouter = () => router;
export const useSearchParams = () => params;
export const usePathname = () => "/";
