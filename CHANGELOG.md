# Changelog

All notable changes to MMM-SimpleTodo will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2025-10-12

### Added
- Initial release of MMM-SimpleTodo
- Interactive todo list management through web interface
- Multiple independent todo queue support
- Add, edit, delete, and check/uncheck tasks
- Optional deadline tracking for tasks
- Automatic ICS calendar file generation
- Integration with MagicMirror's default calendar module
- 2AM daily cleanup of completed tasks
- Persistent storage in JSON format
- Mobile-friendly interface with native keyboard support
- Real-time updates without MagicMirror restart
- Customizable "sticker" appearance for queues
- Configurable options for display and behavior
- Comprehensive documentation and examples

### Features
- **Frontend Module (MMM-SimpleTodo.js)**
  - Interactive UI with click handlers
  - Checkbox toggling for task completion
  - Add/edit/delete task dialogs
  - Deadline input and display
  - Overdue task highlighting
  - Smooth animations and transitions
  - Configurable date formats

- **Backend Helper (node_helper.js)**
  - File-based persistent storage
  - CRUD operations for tasks
  - Automatic ICS file generation
  - Queue management
  - UUID-based unique identifiers
  - Error handling and logging

- **Styling (MMM-SimpleTodo.css)**
  - Glassmorphism effect for stickers
  - Responsive design for mobile devices
  - Custom scrollbar styling
  - Hover effects and animations
  - Overdue task highlighting
  - Checked task visual state

### Configuration Options
- `queueId` - Unique queue identifier (required)
- `queueName` - Display name for queue (required)
- `updateInterval` - Auto-refresh interval
- `showCompleted` - Show completed items before cleanup
- `cleanupTime` - Time to hide completed items (HH:MM)
- `maxItems` - Maximum items to display
- `animationSpeed` - Animation speed
- `showDeadlines` - Show deadline dates
- `allowEdit` - Allow editing items
- `dateFormat` - Moment.js date format

### Documentation
- Comprehensive README with installation instructions
- Configuration examples (minimal, multiple queues, advanced)
- Sample configuration file with all options
- Troubleshooting guide
- Data format documentation
- MIT License included

## [Unreleased]

### Planned Features
- Recurring tasks
- Task priorities and categories
- Custom colors per queue
- Drag-and-drop reordering
- Task search and filtering
- Import/export functionality
- Multi-user support (future consideration)
- Cloud sync (future consideration)

---

## Version Format

- **Major.Minor.Patch** (e.g., 1.0.0)
  - **Major**: Breaking changes
  - **Minor**: New features (backwards compatible)
  - **Patch**: Bug fixes (backwards compatible)

## Links

- [GitHub Repository](https://github.com/YOUR_USERNAME/MMM-SimpleTodo)
- [Issue Tracker](https://github.com/YOUR_USERNAME/MMM-SimpleTodo/issues)
- [MagicMirror² Documentation](https://docs.magicmirror.builders/)
