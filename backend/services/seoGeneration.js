'use strict';

// Only for catalogue-wide outputs that do not depend on the request or user.
// A burst shares a build, but the next request after success or failure always
// reads fresh data. In particular, deploying after an edit cannot hit a TTL.
function shareBuild(build) {
  let pending;
  return () => {
    if (!pending) {
      pending = Promise.resolve().then(build).finally(() => { pending = null; });
    }
    return pending;
  };
}

module.exports = { shareBuild };
