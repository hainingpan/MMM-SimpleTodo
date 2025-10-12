/**
 * Sample MagicMirror Config for MMM-SimpleTodo
 *
 * Copy and paste these module configurations into your config/config.js file
 * Adjust paths and settings as needed for your installation
 */

// Sample configuration showing multiple todo queues and calendar integration
const sampleConfig = {
	modules: [
		// Calendar module to display todo deadlines on the left
		{
			module: "calendar",
			position: "top_left",
			header: "Deadlines & Calendar",
			config: {
				calendars: [
					{
						// Adjust this path to match your MagicMirror installation
						url: "file:///home/pi/MagicMirror/modules/MMM-SimpleTodo/data/todos.ics",
						symbol: "tasks",
						color: "#4CAF50"
					}
					// Add your other calendars here
				],
				maximumEntries: 15,
				displaySymbol: true,
				fade: true
			}
		},

		// First todo queue - Work Tasks
		{
			module: "MMM-SimpleTodo",
			position: "top_right",
			config: {
				queueId: "work",
				queueName: "Work Tasks",
				showDeadlines: true,
				maxItems: 10,
				cleanupTime: "02:00"
			}
		},

		// Second todo queue - Home Tasks
		{
			module: "MMM-SimpleTodo",
			position: "top_right",
			config: {
				queueId: "home",
				queueName: "Home Tasks",
				showDeadlines: true,
				maxItems: 10,
				cleanupTime: "02:00"
			}
		},

		// Third todo queue - Shopping List
		{
			module: "MMM-SimpleTodo",
			position: "middle_right",
			config: {
				queueId: "shopping",
				queueName: "Shopping List",
				showDeadlines: false, // Shopping items typically don't need deadlines
				maxItems: 15,
				cleanupTime: "02:00"
			}
		}

		// Add more queues as needed...
	]
};

/**
 * Minimal Configuration Example
 *
 * This is the absolute minimum required to use MMM-SimpleTodo
 */
const minimalConfig = {
	modules: [
		{
			module: "MMM-SimpleTodo",
			position: "top_right",
			config: {
				queueId: "todos", // Required
				queueName: "My Tasks" // Required
			}
		}
	]
};

/**
 * Advanced Configuration Example
 *
 * Showing all available configuration options
 */
const advancedConfig = {
	modules: [
		{
			module: "MMM-SimpleTodo",
			position: "top_right",
			config: {
				queueId: "advanced-tasks",           // Required: unique identifier
				queueName: "Advanced Task List",     // Required: display name
				updateInterval: 30000,                // Update every 30 seconds
				showCompleted: true,                  // Show completed items
				cleanupTime: "03:00",                 // Cleanup at 3 AM instead of 2 AM
				maxItems: 20,                         // Show up to 20 items
				animationSpeed: 500,                  // Slower animations
				showDeadlines: true,                  // Show deadline dates
				allowEdit: true,                      // Allow editing items
				dateFormat: "ddd, MMM D [at] h:mm A" // Custom date format
			}
		}
	]
};

/**
 * Path Configuration Notes
 *
 * Calendar file paths must be absolute paths. Common installations:
 *
 * Raspberry Pi (default):
 *   file:///home/pi/MagicMirror/modules/MMM-SimpleTodo/data/todos.ics
 *
 * Linux (custom user):
 *   file:///home/YOUR_USERNAME/MagicMirror/modules/MMM-SimpleTodo/data/todos.ics
 *
 * macOS:
 *   file:///Users/YOUR_USERNAME/MagicMirror/modules/MMM-SimpleTodo/data/todos.ics
 *
 * Windows (using WSL):
 *   file:///mnt/c/Users/YOUR_USERNAME/MagicMirror/modules/MMM-SimpleTodo/data/todos.ics
 */

/**
 * Date Format Options (using Moment.js)
 *
 * Common formats:
 *   "MMM D, YYYY"           -> Oct 12, 2025
 *   "YYYY-MM-DD"            -> 2025-10-12
 *   "ddd, MMM D"            -> Sun, Oct 12
 *   "MMM D [at] h:mm A"     -> Oct 12 at 2:30 PM
 *   "dddd, MMMM Do YYYY"    -> Sunday, October 12th 2025
 *
 * See: https://momentjs.com/docs/#/displaying/format/
 */

// Export is not needed - this file is just for reference
// Copy the relevant parts into your config/config.js
