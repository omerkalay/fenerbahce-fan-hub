/** Runs an async task on every item, `size` at a time, and keeps the order. */
const mapInBatches = async (items, size, task) => {
    const results = [];
    for (let index = 0; index < items.length; index += size) {
        results.push(...await Promise.all(items.slice(index, index + size).map((item) => task(item))));
    }
    return results;
};

module.exports = { mapInBatches };
