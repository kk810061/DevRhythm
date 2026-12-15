// The built-in cartoon avatars. A user's profileImage is either "avatar:N" (one of these)
// or an uploaded image as a data URL. New accounts get a random one at sign-up.
import headphones from "../assets/avatars/01-headphones-dev.webp";
import cat from "../assets/avatars/02-cat.webp";
import bear from "../assets/avatars/03-bear.webp";
import astronaut from "../assets/avatars/04-astronaut.webp";
import robot from "../assets/avatars/05-robot.webp";
import raccoon from "../assets/avatars/06-raccoon.webp";
import penguin from "../assets/avatars/07-penguin.webp";
import deer from "../assets/avatars/08-deer.webp";
import fox from "../assets/avatars/09-fox.webp";
import owl from "../assets/avatars/10-owl.webp";
import crocodile from "../assets/avatars/11-crocodile.webp";
import bearHeadband from "../assets/avatars/12-bear-headband.webp";
import alpaca from "../assets/avatars/13-alpaca.webp";
import gorilla from "../assets/avatars/14-gorilla.webp";

export const AVATARS = [
  ["Headphones dev", headphones],
  ["Cat", cat],
  ["Bear", bear],
  ["Astronaut", astronaut],
  ["Robot", robot],
  ["Raccoon", raccoon],
  ["Penguin", penguin],
  ["Deer", deer],
  ["Fox", fox],
  ["Owl", owl],
  ["Crocodile", crocodile],
  ["Headband bear", bearHeadband],
  ["Alpaca", alpaca],
  ["Gorilla", gorilla],
].map(([name, src], index) => ({ key: `avatar:${index + 1}`, name, src }));

const BY_KEY = Object.fromEntries(AVATARS.map((avatar) => [avatar.key, avatar]));

export const isPresetAvatar = (value) => Boolean(BY_KEY[value]);

/** Accounts made before avatars existed have none saved; give them a stable one from their id. */
export function fallbackAvatarKey(seed = "") {
  let hash = 0;
  for (const char of String(seed)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATARS[hash % AVATARS.length].key;
}

/** The image URL to show for a saved profileImage value. */
export function avatarSrc(value, seed) {
  if (value && !BY_KEY[value]) return value;
  return BY_KEY[value || fallbackAvatarKey(seed)].src;
}
