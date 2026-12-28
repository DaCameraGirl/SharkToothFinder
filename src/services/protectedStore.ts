/**
 * Web implementation, used only by the test build with its pretend store. A browser has no protected storage,
 * which is why the public web build has no memberships and no paid tools in it.
 */
export const readProtected = async (key: string): Promise<string | null> => localStorage.getItem(key);
export const writeProtected = async (key: string, value: string): Promise<void> => localStorage.setItem(key, value);
