// Test-only stand-ins for the Mongoose models: documents are built by the real schema
// (so defaults and casting apply) but kept in memory instead of MongoDB.

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = doc.get(key);
    if (expected && typeof expected === "object" && "$gte" in expected) return String(actual) >= expected.$gte;
    return String(actual) === String(expected);
  });
}

function query(result) {
  const chain = {
    sort: () => chain,
    limit: () => chain,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    catch: (reject) => Promise.resolve(result).catch(reject),
  };
  return chain;
}

export function fakeModel(RealModel) {
  const docs = [];

  const wrap = (data) => {
    const doc = new RealModel(data);
    doc.save = async () => doc;
    return doc;
  };

  const applyUpdate = (doc, update) => {
    for (const [path, value] of Object.entries(update.$set || {})) doc.set(path, value);
    for (const [path, value] of Object.entries(update.$push || {})) {
      const list = doc.get(path);
      list.push(...(value.$each || [value]));
      if (value.$slice) doc.set(path, list.slice(value.$slice));
    }
    for (const [path, value] of Object.entries(update.$addToSet || {})) {
      const list = doc.get(path);
      if (!list.includes(value)) list.push(value);
    }
    return doc;
  };

  return {
    reset: () => docs.splice(0),
    create: async (data) => {
      const doc = wrap(data);
      docs.push(doc);
      return doc;
    },
    find: (filter) => query(docs.filter((d) => matches(d, filter))),
    findOne: (filter) => query(docs.find((d) => matches(d, filter)) || null),
    findById: (id) => query(docs.find((d) => String(d._id) === String(id)) || null),
    findByIdAndUpdate: (id, update) => {
      const doc = docs.find((d) => String(d._id) === String(id));
      return query(doc ? applyUpdate(doc, update) : null);
    },
    findOneAndUpdate: (filter, update) => {
      const doc = docs.find((d) => matches(d, filter));
      return query(doc ? applyUpdate(doc, update) : null);
    },
    findOneAndDelete: (filter) => {
      const index = docs.findIndex((d) => matches(d, filter));
      return query(index === -1 ? null : docs.splice(index, 1)[0]);
    },
  };
}
