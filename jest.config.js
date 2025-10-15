/**
 * Jest configuration for MMM-SimpleTodo
 */
module.exports = {
	// Use the Node.js test environment
	testEnvironment: "node",

	// Test file patterns
	testMatch: ["**/tests/**/*.spec.js", "**/tests/**/*.test.js"],

	// Coverage collection
	collectCoverageFrom: [
		"node_helper.js",
		"lib/**/*.js",
		"!node_modules/**"
	],

	// Coverage thresholds
	coverageThreshold: {
		global: {
			branches: 80,
			functions: 80,
			lines: 80,
			statements: 80
		}
	},

	// Coverage reporters
	coverageReporters: ["text", "lcov", "html"],

	// Clear mocks between tests
	clearMocks: true,

	// Verbose output
	verbose: true,

	// Test timeout (10 seconds)
	testTimeout: 10000
};
