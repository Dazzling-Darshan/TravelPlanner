/**
 * Creates a chainable thenable mimicking a Mongoose Query
 * (.select, .populate, .sort, .lean, .limit, .skip, .exec).
 */
export function mockQuery(value) {
    const query = {
        select() {
            return query;
        },
        populate() {
            return query;
        },
        sort() {
            return query;
        },
        lean() {
            return query;
        },
        limit() {
            return query;
        },
        skip() {
            return query;
        },
        exec() {
            return Promise.resolve(value);
        },
        then(onFulfilled, onRejected) {
            return Promise.resolve(value).then(onFulfilled, onRejected);
        },
        catch(onRejected) {
            return Promise.resolve(value).catch(onRejected);
        },
    };
    return query;
}
