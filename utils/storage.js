import AsyncStorage from '@react-native-async-storage/async-storage';

export async function getData(key) {
  try {
    const json = await AsyncStorage.getItem(key);
    return json != null ? JSON.parse(json) : null;
  } catch (error) {
    console.log('getData error', error);
    return null;
  }
}

export async function saveData(key, value) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.log('saveData error', error);
  }
}

export async function appendData(key, item) {
  try {
    const current = (await getData(key)) || [];
    const next = [item, ...current];
    await saveData(key, next);
    return next;
  } catch (error) {
    console.log('appendData error', error);
    return [];
  }
}
