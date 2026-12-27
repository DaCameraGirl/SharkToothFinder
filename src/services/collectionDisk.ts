import AsyncStorage from '@react-native-async-storage/async-storage';

/** Web implementation. `collectionDisk.native.ts` keeps the collection in a file on phones. */
export const COLLECTION_KEY = '@sharktoothfinder/collection_v1';

export const readCollectionText = () => AsyncStorage.getItem(COLLECTION_KEY);
export const writeCollectionText = (text: string) => AsyncStorage.setItem(COLLECTION_KEY, text);
export const setAsideCollectionText = (text: string) => AsyncStorage.setItem(`${COLLECTION_KEY}_unreadable`, text);
