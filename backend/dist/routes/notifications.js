"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const notificationScheduler_1 = require("../services/notificationScheduler");
const router = (0, express_1.Router)();
// Get all notifications for manager
router.get('/', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        const unreadOnly = req.query.unread === 'true';
        const notifications = (0, notificationScheduler_1.getManagerNotifications)(unreadOnly);
        const unreadCount = (0, notificationScheduler_1.getUnreadCount)();
        res.json({
            notifications,
            unreadCount
        });
    }
    catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ message: 'Error fetching notifications' });
    }
});
// Get tables nearing vacate time
router.get('/tables-nearing-vacate', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        const tables = await (0, notificationScheduler_1.getTablesNearingVacate)();
        res.json(tables);
    }
    catch (error) {
        console.error('Error fetching tables nearing vacate:', error);
        res.status(500).json({ message: 'Error fetching tables' });
    }
});
// Get unread count
router.get('/unread-count', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        res.json({ count: (0, notificationScheduler_1.getUnreadCount)() });
    }
    catch (error) {
        res.status(500).json({ message: 'Error fetching count' });
    }
});
// Mark notification as read
router.patch('/:id/read', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        const { id } = req.params;
        const success = (0, notificationScheduler_1.markNotificationRead)(parseInt(id));
        if (success) {
            res.json({ message: 'Notification marked as read' });
        }
        else {
            res.status(404).json({ message: 'Notification not found' });
        }
    }
    catch (error) {
        res.status(500).json({ message: 'Error updating notification' });
    }
});
// Mark all as read
router.patch('/read-all', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        (0, notificationScheduler_1.markAllNotificationsRead)();
        res.json({ message: 'All notifications marked as read' });
    }
    catch (error) {
        res.status(500).json({ message: 'Error updating notifications' });
    }
});
exports.default = router;
//# sourceMappingURL=notifications.js.map