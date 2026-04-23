const { randomUUID } = require('crypto');

const uuidv4 = () => randomUUID();

const users = [];
const posts = [];

module.exports = { users, posts, uuidv4 };
