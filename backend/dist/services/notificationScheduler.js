"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduleVacateNotification = scheduleVacateNotification;
exports.cancelNotification = cancelNotification;
exports.getManagerNotifications = getManagerNotifications;
exports.markNotificationRead = markNotificationRead;
exports.markAllNotificationsRead = markAllNotificationsRead;
exports.getTablesNearingVacate = getTablesNearingVacate;
exports.getUnreadCount = getUnreadCount;
const database_1 = __importDefault(require("../config/database"));
// Store for active notifications
const scheduledNotifications = new Map();
let notificationIdCounter = 1;
const managerNotifications = [];
// Get system setting
async function getSetting(key, defaultValue) {
    try {
        const [rows] = await database_1.default.query('SELECT setting_value FROM system_settings WHERE setting_key = ?', [key]);
        return rows.length > 0 ? rows[0].setting_value : defaultValue;
    }
    catch {
        return defaultValue;
    }
}
// Schedule a notification for table vacate
async function scheduleVacateNotification(tableId, tableNumber, customerId, customerName, durationMinutes) {
    // Cancel any existing notification for this table
    cancelNotification(tableId);
    const notifyMinutesBefore = parseInt(await getSetting('notification_minutes_before', '5'));
    const now = new Date();
    const expectedVacateTime = new Date(now.getTime() + durationMinutes * 60 * 1000);
    const notifyAt = new Date(expectedVacateTime.getTime() - notifyMinutesBefore * 60 * 1000);
    // If notification time is in the past, notify immediately
    const delay = Math.max(0, notifyAt.getTime() - now.getTime());
    console.log(`[Scheduler] Scheduling notification for Table #${tableNumber}`);
    console.log(`  - Duration: ${durationMinutes} minutes`);
    console.log(`  - Expected vacate: ${expectedVacateTime.toLocaleTimeString()}`);
    console.log(`  - Notify at: ${notifyAt.toLocaleTimeString()} (in ${Math.round(delay / 1000 / 60)} minutes)`);
    const timeoutId = setTimeout(() => {
        triggerNotification(tableId);
    }, delay);
    scheduledNotifications.set(tableId, {
        tableId,
        tableNumber,
        customerId,
        customerName,
        expectedVacateTime,
        notifyAt,
        timeoutId
    });
}
// Trigger the notification
function triggerNotification(tableId) {
    const scheduled = scheduledNotifications.get(tableId);
    if (!scheduled)
        return;
    const vacateTime = scheduled.expectedVacateTime.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit'
    });
    const notification = {
        id: notificationIdCounter++,
        tableId: scheduled.tableId,
        tableNumber: scheduled.tableNumber,
        customerName: scheduled.customerName,
        expectedVacateTime: scheduled.expectedVacateTime,
        message: `Table #${scheduled.tableNumber} will be vacated at ${vacateTime} (in 5 minutes). Customer: ${scheduled.customerName}`,
        createdAt: new Date(),
        read: false
    };
    managerNotifications.unshift(notification);
    // Keep only last 50 notifications
    if (managerNotifications.length > 50) {
        managerNotifications.pop();
    }
    console.log(`[Notification] ${notification.message}`);
    // Remove from scheduled
    scheduledNotifications.delete(tableId);
}
// Cancel a scheduled notification
function cancelNotification(tableId) {
    const scheduled = scheduledNotifications.get(tableId);
    if (scheduled) {
        clearTimeout(scheduled.timeoutId);
        scheduledNotifications.delete(tableId);
        console.log(`[Scheduler] Cancelled notification for Table #${scheduled.tableNumber}`);
    }
}
// Get all manager notifications
function getManagerNotifications(unreadOnly = false) {
    if (unreadOnly) {
        return managerNotifications.filter(n => !n.read);
    }
    return [...managerNotifications];
}
// Mark notification as read
function markNotificationRead(notificationId) {
    const notification = managerNotifications.find(n => n.id === notificationId);
    if (notification) {
        notification.read = true;
        return true;
    }
    return false;
}
// Mark all notifications as read
function markAllNotificationsRead() {
    managerNotifications.forEach(n => n.read = true);
}
// Get tables nearing vacate time
async function getTablesNearingVacate() {
    const notifyMinutesBefore = parseInt(await getSetting('notification_minutes_before', '5'));
    const now = new Date();
    const result = [];
    scheduledNotifications.forEach(scheduled => {
        const minutesUntilVacate = Math.round((scheduled.expectedVacateTime.getTime() - now.getTime()) / 1000 / 60);
        if (minutesUntilVacate <= notifyMinutesBefore + 5 && minutesUntilVacate > 0) {
            result.push({
                tableId: scheduled.tableId,
                tableNumber: scheduled.tableNumber,
                customerName: scheduled.customerName,
                expectedVacateTime: scheduled.expectedVacateTime,
                minutesRemaining: minutesUntilVacate
            });
        }
    });
    return result.sort((a, b) => a.minutesRemaining - b.minutesRemaining);
}
// Get count of unread notifications
function getUnreadCount() {
    return managerNotifications.filter(n => !n.read).length;
}
//# sourceMappingURL=notificationScheduler.js.map