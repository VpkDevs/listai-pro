'use strict';

// Run the only server process directly. Production supervisors receive the
// actual exit status and SIGTERM reaches the server without a wrapper.
require('./webServer').startFromEnvironment();
