import { doc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";

export const markNotificationRead = (userId, notificationId) => {
  if (!userId || !notificationId) {
    throw new Error("User and notification IDs are required.");
  }

  return updateDoc(doc(db, "users", userId, "notifications", notificationId), {
    read: true
  });
};
