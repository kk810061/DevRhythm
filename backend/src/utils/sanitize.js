import { presentGrowth } from "./growth.js";

export function sanitizeUser(user) {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  obj.growth = presentGrowth(obj.growth);
  return obj;
}
