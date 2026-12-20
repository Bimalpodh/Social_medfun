import { auth, functions } from './firebase';
import { httpsCallable } from 'firebase/functions';
import { uploadMedia } from './cloudinary';

const MAX_STORY_FILE_SIZE = 15 * 1024 * 1024;
const STORY_MEDIA_TYPES = ['image', 'video'];
const callPrepareStoryUpload = httpsCallable(functions, 'prepareStoryUpload');
const callCreateStory = httpsCallable(functions, 'createStory');
const callDeleteStory = httpsCallable(functions, 'deleteStory');

export const uploadStory = async (currentUser, file) => {
  const authenticatedUser = auth.currentUser;
  const userId = authenticatedUser?.uid;
  if (!userId || !currentUser || (currentUser.id || currentUser.uid) !== userId) {
    throw new Error("Sign in again before uploading a story.");
  }
  if (!file || !STORY_MEDIA_TYPES.includes(file.type.split('/')[0])) {
    throw new Error("Choose a supported image or video file.");
  }
  if (file.size > MAX_STORY_FILE_SIZE) {
    throw new Error("Story files must be 15 MB or smaller.");
  }

  const storyId = crypto.randomUUID();
  const mediaType = file.type.split('/')[0];
  const publicId = `stories/${userId}/${storyId}`;

  await callPrepareStoryUpload({ storyId, publicId, mediaType });

  const result = await uploadMedia(file, { publicId });
  if (!result?.url || !result.public_id || result.public_id !== publicId || result.type !== mediaType) {
    throw new Error("The media upload did not return valid story details.");
  }

  const { data } = await callCreateStory({
    storyId,
    publicId,
    mediaUrl: result.url,
    mediaType
  });
  return data.storyId;
};

export const deleteStory = async (storyId) => {
  if (!storyId) throw new Error("A story ID is required.");
  const { data } = await callDeleteStory({ storyId });
  return data.deleted;
};

/**
 * Groups raw stories by userId.
 */
export const aggregateStories = (rawStories) => {
  const userMap = {};

  rawStories.forEach(story => {
    const { userId, username, avatar } = story;
    if (!userMap[userId]) {
      userMap[userId] = {
        id: userId,
        username,
        avatar,
        items: []
      };
    }
    userMap[userId].items.push({
      id: story.id,
      url: story.mediaUrl,
      mediaType: story.mediaType,
      createdAt: story.createdAt,
      expiresAt: story.expiresAt
    });
  });

  // Sort items by createdAt within each user
  Object.values(userMap).forEach(user => {
    user.items.sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
  });

  return Object.values(userMap);
};
