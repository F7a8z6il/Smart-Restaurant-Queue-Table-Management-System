interface ManagerNotification {
    id: number;
    tableId: number;
    tableNumber: number;
    customerName: string;
    expectedVacateTime: Date;
    message: string;
    createdAt: Date;
    read: boolean;
}
export declare function scheduleVacateNotification(tableId: number, tableNumber: number, customerId: number, customerName: string, durationMinutes: number): Promise<void>;
export declare function cancelNotification(tableId: number): void;
export declare function getManagerNotifications(unreadOnly?: boolean): ManagerNotification[];
export declare function markNotificationRead(notificationId: number): boolean;
export declare function markAllNotificationsRead(): void;
export declare function getTablesNearingVacate(): Promise<any[]>;
export declare function getUnreadCount(): number;
export {};
//# sourceMappingURL=notificationScheduler.d.ts.map