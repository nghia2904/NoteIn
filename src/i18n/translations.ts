import type { DailyTemplate, EventItem } from '../types/schedule';

export type Language = 'vi' | 'en';

export const translations = {
  vi: {
    // Lock Screen Top & Tabs (Matching Design Mockup 1, 2, 3)
    lockBrand: 'LOCKNOTE',
    sessionPrefix: 'BUỔI',
    sessionMorning: 'SÁNG',
    sessionNoon: 'TRƯA',
    sessionAfternoon: 'CHIỀU',
    sessionEvening: 'TỐI',
    sessionNight: 'ĐÊM',
    lsTabDaily: 'Lịch Daily',
    lsTabCalendar: 'Lịch Bàn',
    lsTabHidden: 'Ẩn Lịch',
    lsNowBannerPrefix: 'Đang tới giờ:',
    lsNextBannerPrefix: 'Kế tiếp:',
    lsAddBtn: '+ Thêm',
    lsAddNoteBtn: '+ Ghi chú',
    lsSelectedDateTitle: 'CHI TIẾT NGÀY ĐANG CHỌN',
    lsHiddenBanner: 'Đã ẩn lịch – Đang hiển thị hình nền & thông báo chuẩn',
    lsNoUpcomingEvents: 'Không có sự kiện Lịch Bàn nào trong 7 ngày tới',
    lsOpenFullAppBtn: 'Chạm để mở App Quản Lý đầy đủ',
    lsBackToLockScreenBtn: 'Trải nghiệm Màn Hình Khóa',
    inDaysLabel: 'Còn',
    daysUnit: 'ngày',
    todayLabel: 'Hôm nay',
    tomorrowLabel: 'Ngày mai',

    // Bottom Tabs in Full App
    tabDaily: 'Lịch ngày',
    tabCalendar: 'Lịch bàn',
    tabOther: 'Other',

    // Vehicle maintenance
    maintenanceDustFloodTitle: 'Đường bụi hoặc thường xuyên ngập',
    maintenanceDustFloodDescription: 'Điều kiện đường khắc nghiệt có thể làm chu kỳ bảo dưỡng ngắn hơn.',
    maintenanceHeavyLoadTitle: 'Chở nặng hoặc đi hai người',
    maintenanceHeavyLoadDescription: 'Tải trọng cao thường xuyên làm các bộ phận nhanh hao mòn hơn.',
    maintenanceUsageLight: 'Ít',
    maintenanceUsageOccasional: 'Thỉnh thoảng',
    maintenanceUsageFrequent: 'Thường xuyên',
    maintenanceAgeUnder1: '< 1 tháng',
    maintenanceAge1To3: '1–3 tháng',
    maintenanceAge3To6: '3–6 tháng',
    maintenanceAge6To12: '6–12 tháng',
    maintenanceAge1To2: '1–2 năm',
    maintenanceAgeOver2: '> 2 năm',
    maintenanceSetupAgeRequiredTitle: 'Chưa chọn khoảng thời gian',
    maintenanceSetupAgeRequiredMessage:
      'Hãy chọn một mốc tuổi sử dụng cho mỗi hạng mục đã chọn “Nhớ khoảng thời gian”.',
    maintenanceOdoLowerTitle: 'Xác nhận giảm ODO',
    maintenanceOdoLowerMessage: [
      'ODO mới thấp hơn ODO đã lưu. Lịch sử ODO sẽ được đặt lại',
      'vì các mốc cũ không còn phù hợp.',
    ].join(' '),
    maintenanceOdoLowerAction: 'Đặt lại và tiếp tục',
    maintenanceServiceConfirmTitle: 'Xác nhận bảo dưỡng',
    maintenanceServiceConfirmMessage: 'Ghi nhận đã thay hoặc kiểm tra {name}?',
    maintenanceServiceConfirmAction: 'Ghi nhận',
    maintenanceCheckDone: 'Vừa kiểm tra',
    maintenanceReplaceDone: 'Vừa thay xong',
    maintenanceTimeOnlyAction: 'Vừa thay/kiểm tra',
    maintenanceTimeOnlyRecent: 'Đã ghi nhận vừa thay/kiểm tra gần đây.',
    maintenanceOverdue: 'Đã đến hạn',
    maintenanceWarning: 'Sắp cần kiểm tra',
    maintenanceOk: 'Ổn',
    maintenanceRemainingKm: 'còn {value} km',
    maintenanceRemainingMonths: 'còn {value} tháng',
    maintenanceOverdueKm: 'quá {value} km',
    maintenanceOverdueMonths: 'quá {value} tháng',

    // Daily Tab
    dailyHeaderTitle: 'Quản Lý Lịch Ngày',
    dailyHeaderSub: 'Các khung giờ lặp lại cố định mỗi ngày',
    lockScreenBtn: 'Màn hình khóa',
    currentTaskLabel: 'ĐANG DIỄN RA',
    upcomingTaskLabel: 'SẮP TỚI',
    finishedToday: 'Hôm nay đã hoàn thành tất cả lịch trình',
    noScheduleToday: 'Chưa có lịch trình nào cho hôm nay',
    minutesLeft: 'phút còn lại',
    minutesUntil: 'phút nữa',
    progressLabel: 'Tiến độ khung giờ',
    conflictWarning: 'Trùng giờ',
    findFreeTimeBtn: 'Gợi ý giờ',
    freeTimeSuggestionsTitle: 'Khung giờ có thể chuyển tới',
    noFreeTimeSuggestions: 'Không có khung giờ trống đủ dài từ 05:00 đến 22:00.',
    applySuggestionTitle: 'Đổi giờ khung Daily?',
    applySuggestionMessage:
      'Khung Daily lặp lại. Giờ mới sẽ áp dụng cho tất cả ngày lặp, không chỉ hôm nay. Sự kiện ở ngày khác chưa được kiểm tra.',
    applySuggestionBtn: 'Tiếp tục chỉnh sửa',
    noNote: 'Không có ghi chú',
    eventBadge: 'Sự kiện',
    dailyBadge: 'Hằng ngày',
    addSlotBtn: '+ Khung giờ',
    editSlotTitle: 'Chỉnh sửa khung giờ Daily',
    newSlotTitle: 'Thêm khung giờ Daily mới',
    slotStartPlaceholder: 'Bắt đầu (VD: 06:00)',
    slotEndPlaceholder: 'Kết thúc (VD: 07:30)',
    slotTitlePlaceholder: 'Tên hoạt động hằng ngày',
    slotNotePlaceholder: 'Ghi chú chi tiết',
    saveSlotBtn: 'Lưu vào Lịch ngày',
    cancelBtn: 'Hủy',
    editBtn: 'Sửa',
    deleteBtn: 'Xóa',
    confirmDeleteTitle: 'Xác nhận xóa',
    confirmDeleteMsg: 'Bạn có chắc muốn xóa mục này khỏi lịch?',

    // Calendar (Desk Calendar) Tab
    calendarHeaderTitle: 'Cuốn Lịch Để Bàn',
    calendarHeaderSub: 'Quản lý sự kiện theo ngày',
    todayBtn: 'Hôm nay',
    weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    eventsOnDate: 'Sự kiện ngày',
    noEventsOnDate: 'Chưa có sự kiện nào trong ngày này.',
    addEventTitle: 'Thêm sự kiện Lịch Bàn',
    eventTimePlaceholder: 'Giờ (VD: 08:30)',
    eventDurationPlaceholder: 'Thời lượng (phút, VD: 60)',
    eventTitlePlaceholder: 'Tiêu đề sự kiện',
    eventNotePlaceholder: 'Mô tả của sự kiện',
    saveEventBtn: 'Lưu sự kiện vào ngày này',
    syncEventNotifBtn: 'Cập nhật thông báo Lịch Bàn (7 ngày tới)',
    syncSuccessTitle: 'Đã cập nhật thông báo Lịch Bàn!',
    syncSuccessMsg:
      'Chỉ các sự kiện Lịch Bàn diễn ra trong vòng 7 ngày tới mới được thông báo theo định dạng:\nTiêu đề: hh:mm dd/mm/yy(tiêu đề event)\nNội dung: mô tả của event',

    // Transparency labels
    lsTransparencyUltra: 'Trong suốt cao',
    lsTransparencyGlass: 'Kính mờ vừa',
    lsTransparencyFrosted: 'Rõ nét',

    // Other Tab (Settings & Utilities)
    otherTitle: 'Other',
    helpBtn: 'Trợ giúp',
    helpModalTitle: 'Hướng dẫn sử dụng NoteIn',
    helpModalBody:
      '• Lịch ngày: khung giờ lặp lại mỗi ngày, có tiến độ và cảnh báo trùng giờ.\n• Lịch bàn: sự kiện theo từng ngày.\n• Định Kỳ: theo dõi bảo dưỡng xe và nhắc nhập ODO hằng tháng.\n• Other: ngôn ngữ, giao diện, thông báo lịch hiện tại (Android) và thống kê.',
    closeBtn: 'Đóng',

    sectionGeneral: 'Cài đặt chung & Ngôn ngữ',
    settingLanguage: 'Ngôn ngữ / Language',
    langVietnamese: 'Tiếng Việt',
    langEnglish: 'English',

    sectionLockScreen: 'Tùy chỉnh Màn hình khóa & Thông báo',
    androidScheduleNotification: 'Thông báo lịch hiện tại (Android)',
    androidScheduleNotificationSub:
      'Cập nhật khi mở app; có thể bị gỡ trên một số phiên bản Android.',
    androidScheduleNotificationEnabled: 'Đang bật · chạm để tắt',
    androidScheduleNotificationDisabled: 'Đang tắt · chạm để bật',
    androidScheduleNotificationChannel: 'Lịch hiện tại',
    androidSchedulePermissionDenied:
      'Chưa được cấp quyền thông báo. Hãy bật quyền trong cài đặt Android để sử dụng tính năng này.',
    androidNotificationError: 'Không thể cập nhật thông báo Android lúc này.',
    settingOpenTransparentLS: 'Mở giao diện Màn hình khóa',
    settingOpenTransparentLSSub: 'Xem 3 chế độ: Lịch Daily · Lịch Bàn · Ẩn Lịch',
    settingPushOSLockScreen: 'Làm mới thông báo Lịch Bàn (Trước 1 tuần)',
    settingPushOSLockScreenSub: 'Format: hh:mm dd/mm/yy(tiêu đề) · Nội dung: mô tả',
    settingLSTransparency: 'Độ trong suốt thẻ kính',
    settingLSWallpaper: 'Chủ đề hình nền Màn hình khóa',
    wallpaperNames: ['Cực Quang Đêm', 'Hoàng Hôn Tím', 'Đại Dương Sâu', 'Rừng Sương Mù'],

    sectionAppearance: 'Giao diện App Quản Lý & Dữ liệu',
    settingTheme: 'Chế độ màu App Quản Lý',
    themeLight: 'Sáng (Cam Trắng)',
    themeDark: 'Tối (Xanh Đêm)',
    settingManageDailies: 'Thêm khung giờ Daily mới',
    settingResetData: 'Khôi phục dữ liệu mẫu mặc định',
    resetConfirmTitle: 'Khôi phục dữ liệu mẫu?',
    resetConfirmAsk: 'Lịch ngày, sự kiện và trạng thái hoàn thành sẽ về dữ liệu mẫu. Dữ liệu bảo dưỡng xe được giữ nguyên.',
    resetConfirmMsg: 'Đã khôi phục dữ liệu mẫu theo ngôn ngữ hiện tại!',
    invalidTimeTitle: 'Giờ không hợp lệ',
    invalidTimeMsg: 'Nhập giờ dạng HH:mm (00:00–23:59), giờ bắt đầu và kết thúc phải khác nhau.',

    sectionReports: 'Báo cáo & Thống kê',
    reportDailyCompletion: 'Tỷ lệ hoàn thành Daily hôm nay',
    reportDailyHours: 'Tổng thời gian lịch cố định / ngày',
    reportMonthlyEvents: 'Sự kiện Lịch Bàn sắp tới (7 ngày)',
    tasksCompletedUnit: 'mục đã xong',
    hoursUnit: 'giờ',
    eventsUnit: 'sự kiện',
  },
  en: {
    // Lock Screen Top & Tabs (Matching Design Mockup 1, 2, 3)
    lockBrand: 'LOCKNOTE',
    sessionPrefix: '',
    sessionMorning: 'MORNING',
    sessionNoon: 'NOON',
    sessionAfternoon: 'AFTERNOON',
    sessionEvening: 'EVENING',
    sessionNight: 'NIGHT',
    lsTabDaily: 'Daily Schedule',
    lsTabCalendar: 'Desk Calendar',
    lsTabHidden: 'Hide Schedule',
    lsNowBannerPrefix: 'Now active:',
    lsNextBannerPrefix: 'Up next:',
    lsAddBtn: '+ Add',
    lsAddNoteBtn: '+ Note',
    lsSelectedDateTitle: 'SELECTED DATE DETAILS',
    lsHiddenBanner: 'Schedule hidden – Showing wallpaper & standard notifications',
    lsNoUpcomingEvents: 'No Desk Calendar events within the next 7 days',
    lsOpenFullAppBtn: 'Tap to open Full Management App',
    lsBackToLockScreenBtn: 'Lock Screen Mode',
    inDaysLabel: 'In',
    daysUnit: 'days',
    todayLabel: 'Today',
    tomorrowLabel: 'Tomorrow',

    // Bottom Tabs in Full App
    tabDaily: 'Daily',
    tabCalendar: 'Calendar',
    tabOther: 'Other',

    // Vehicle maintenance
    maintenanceDustFloodTitle: 'Dusty or frequently flooded roads',
    maintenanceDustFloodDescription: 'Harsh road conditions can shorten maintenance intervals.',
    maintenanceHeavyLoadTitle: 'Heavy loads or frequent two-up riding',
    maintenanceHeavyLoadDescription: 'Frequent heavy loads can increase component wear.',
    maintenanceUsageLight: 'Rarely',
    maintenanceUsageOccasional: 'Sometimes',
    maintenanceUsageFrequent: 'Often',
    maintenanceAgeUnder1: '< 1 month',
    maintenanceAge1To3: '1–3 months',
    maintenanceAge3To6: '3–6 months',
    maintenanceAge6To12: '6–12 months',
    maintenanceAge1To2: '1–2 years',
    maintenanceAgeOver2: '> 2 years',
    maintenanceSetupAgeRequiredTitle: 'Choose an age range',
    maintenanceSetupAgeRequiredMessage:
      'Choose an age range for every item marked “Remember a time range”.',
    maintenanceOdoLowerTitle: 'Confirm lower ODO',
    maintenanceOdoLowerMessage: [
      'The new ODO is lower than the saved value. ODO history will be reset',
      'because its entries no longer match.',
    ].join(' '),
    maintenanceOdoLowerAction: 'Reset and continue',
    maintenanceServiceConfirmTitle: 'Confirm maintenance',
    maintenanceServiceConfirmMessage: 'Record {name} as replaced or checked?',
    maintenanceServiceConfirmAction: 'Record',
    maintenanceCheckDone: 'Just checked',
    maintenanceReplaceDone: 'Just replaced',
    maintenanceTimeOnlyAction: 'Just replaced/checked',
    maintenanceTimeOnlyRecent: 'Recent replacement/inspection recorded.',
    maintenanceOverdue: 'Due',
    maintenanceWarning: 'Needs attention soon',
    maintenanceOk: 'OK',
    maintenanceRemainingKm: '{value} km remaining',
    maintenanceRemainingMonths: '{value} months remaining',
    maintenanceOverdueKm: '{value} km overdue',
    maintenanceOverdueMonths: '{value} months overdue',

    // Daily Tab
    dailyHeaderTitle: 'Manage Daily Schedule',
    dailyHeaderSub: 'Recurring daily time slots',
    lockScreenBtn: 'Lock Screen',
    currentTaskLabel: 'IN PROGRESS',
    upcomingTaskLabel: 'UP NEXT',
    finishedToday: 'All scheduled tasks completed for today',
    noScheduleToday: 'No schedule items for today',
    minutesLeft: 'min left',
    minutesUntil: 'min until',
    progressLabel: 'Slot Progress',
    conflictWarning: 'Overlap',
    findFreeTimeBtn: 'Suggest a time',
    freeTimeSuggestionsTitle: 'Available time suggestions',
    noFreeTimeSuggestions: 'No free interval long enough was found between 5:00 and 22:00.',
    applySuggestionTitle: 'Change this Daily time?',
    applySuggestionMessage:
      'Daily slots repeat. The new time will apply to every matching day, not only today. Events on other dates are not checked.',
    applySuggestionBtn: 'Continue editing',
    noNote: 'No notes',
    eventBadge: 'Event',
    dailyBadge: 'Daily',
    addSlotBtn: '+ Time Slot',
    editSlotTitle: 'Edit Daily Time Slot',
    newSlotTitle: 'Add New Daily Time Slot',
    slotStartPlaceholder: 'Start (e.g. 06:00)',
    slotEndPlaceholder: 'End (e.g. 07:30)',
    slotTitlePlaceholder: 'Daily activity title',
    slotNotePlaceholder: 'Activity details',
    saveSlotBtn: 'Save to Daily Schedule',
    cancelBtn: 'Cancel',
    editBtn: 'Edit',
    deleteBtn: 'Delete',
    confirmDeleteTitle: 'Confirm Delete',
    confirmDeleteMsg: 'Are you sure you want to remove this item?',

    // Calendar (Desk Calendar) Tab
    calendarHeaderTitle: 'Desk Calendar',
    calendarHeaderSub: 'Manage events by date',
    todayBtn: 'Today',
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    eventsOnDate: 'Events on',
    noEventsOnDate: 'No events scheduled for this date.',
    addEventTitle: 'Add Desk Calendar Event',
    eventTimePlaceholder: 'Time (e.g. 08:30)',
    eventDurationPlaceholder: 'Duration (min, e.g. 60)',
    eventTitlePlaceholder: 'Event title',
    eventNotePlaceholder: 'Event description',
    saveEventBtn: 'Save Event to This Date',
    syncEventNotifBtn: 'Refresh Event Notifications (Next 7 Days)',
    syncSuccessTitle: 'Desk Calendar Notifications Updated!',
    syncSuccessMsg:
      'Only Desk Calendar events within the next 7 days are notified using the format:\nTitle: hh:mm dd/mm/yy(event title)\nBody: event description',

    // Transparency labels
    lsTransparencyUltra: 'Ultra Clear',
    lsTransparencyGlass: 'Medium Glass',
    lsTransparencyFrosted: 'High Contrast',

    // Other Tab (Settings & Utilities)
    otherTitle: 'Other',
    helpBtn: 'Help',
    helpModalTitle: 'How to use NoteIn',
    helpModalBody:
      '• Daily Schedule: recurring time slots with progress tracking and overlap alerts.\n• Desk Calendar: events by date.\n• Periodic: vehicle maintenance tracking with monthly ODO reminders.\n• Other: language, theme, Android schedule notification, and statistics.',
    closeBtn: 'Close',

    sectionGeneral: 'General & Language',
    settingLanguage: 'Language / Ngôn ngữ',
    langVietnamese: 'Tiếng Việt',
    langEnglish: 'English',

    sectionLockScreen: 'Lock Screen & Notification Settings',
    androidScheduleNotification: 'Current schedule notification (Android)',
    androidScheduleNotificationSub:
      'Updates while the app is open; it may be dismissed on some Android versions.',
    androidScheduleNotificationEnabled: 'On · tap to turn off',
    androidScheduleNotificationDisabled: 'Off · tap to turn on',
    androidScheduleNotificationChannel: 'Current schedule',
    androidSchedulePermissionDenied:
      'Notification permission was not granted. Enable it in Android settings to use this feature.',
    androidNotificationError: 'The Android notification could not be updated.',
    settingOpenTransparentLS: 'Open Lock Screen View',
    settingOpenTransparentLSSub: 'View 3 modes: Daily · Desk Calendar · Hidden',
    settingPushOSLockScreen: 'Refresh Desk Calendar Alerts (1 Week Prior)',
    settingPushOSLockScreenSub: 'Format: hh:mm dd/mm/yy(title) · Body: description',
    settingLSTransparency: 'Glass Card Transparency',
    settingLSWallpaper: 'Lock Screen Wallpaper Theme',
    wallpaperNames: ['Aurora Night', 'Purple Sunset', 'Deep Ocean', 'Misty Forest'],

    sectionAppearance: 'Management App Theme & Data',
    settingTheme: 'Management App Theme Colour',
    themeLight: 'Light (Warm Orange)',
    themeDark: 'Dark (Midnight)',
    settingManageDailies: 'Add New Daily Time Slot',
    settingResetData: 'Restore Default Demo Data',
    resetConfirmTitle: 'Restore demo data?',
    resetConfirmAsk: 'Daily schedule, events and completion history will be reset to demo data. Vehicle maintenance data is kept.',
    resetConfirmMsg: 'Default sample schedule restored in English!',
    invalidTimeTitle: 'Invalid time',
    invalidTimeMsg: 'Enter time as HH:mm (00:00–23:59); start and end must be different.',

    sectionReports: 'Reports & Statistics',
    reportDailyCompletion: "Today's Daily Completion",
    reportDailyHours: 'Total Daily Routine Hours',
    reportMonthlyEvents: 'Upcoming Events (Next 7 Days)',
    tasksCompletedUnit: 'completed',
    hoursUnit: 'hrs',
    eventsUnit: 'events',
  },
} as const;

const defaultDailyTranslations: Record<
  string,
  { vi: { title: string; note: string }; en: { title: string; note: string } }
> = {
  'daily-1': {
    vi: { title: 'Học bài & Ôn ngoại ngữ', note: 'Học 30 từ vựng mới, làm đề luyện nghe' },
    en: { title: 'Study & Language Practice', note: 'Learn 30 new words, listening practice' },
  },
  'daily-2': {
    vi: { title: 'Tập thể dục & Ăn sáng', note: 'Chạy bộ 20 phút, uống đủ nước' },
    en: { title: 'Morning Workout & Breakfast', note: '20-min jog and stay hydrated' },
  },
  'daily-3': {
    vi: { title: 'Làm việc / Học tập ca sáng', note: 'Tập trung xử lý các đầu việc quan trọng' },
    en: { title: 'Morning Deep Work Session', note: 'Focus on high-priority tasks' },
  },
  'daily-4': {
    vi: { title: 'Ăn trưa & Nghỉ ngơi', note: 'Ăn trưa đúng giờ, chợp mắt 15 phút' },
    en: { title: 'Lunch & Midday Rest', note: 'Healthy lunch and 15-min power nap' },
  },
  'daily-5': {
    vi: { title: 'Chạy dự án & Họp nhóm', note: 'Hoàn thiện giao diện app & gửi báo cáo' },
    en: { title: 'Project Sprint & Team Sync', note: 'Polish app UI & send daily report' },
  },
  'daily-6': {
    vi: { title: 'Ăn tối & Thư giãn', note: 'Ăn tối đúng giờ và nghỉ ngơi' },
    en: { title: 'Dinner & Unwind', note: 'Enjoy dinner and relax with family' },
  },
  'daily-7': {
    vi: { title: 'Ôn bài & Lên lịch ngày mai', note: 'Tổng kết công việc hôm nay & chuẩn bị cho ngày mai' },
    en: { title: 'Evening Review & Plan Tomorrow', note: 'Review today and prepare for tomorrow' },
  },
  'daily-8': {
    vi: { title: 'Đọc sách & Nghỉ ngơi đêm', note: 'Đọc sách 30 phút và ngủ đúng giờ' },
    en: { title: 'Night Reading & Rest', note: 'Read for 30 mins and sleep on time' },
  },
};

const defaultEventTranslations: Record<
  string,
  { vi: { title: string; note: string }; en: { title: string; note: string } }
> = {
  'event-1': {
    vi: { title: 'Họp ra mắt ý tưởng App Lịch Khóa', note: 'Chuẩn bị bản demo UI, iOS và Web/PC' },
    en: { title: 'Lock Screen Schedule App Pitch', note: 'Prepare UI demo for iOS and Web/PC' },
  },
  'event-2': {
    vi: { title: 'Sinh nhật bạn thân tại Quận 1', note: 'Nhớ mang theo quà đã chuẩn bị' },
    en: { title: "Best Friend's Birthday Party", note: 'Remember to bring the prepared gift' },
  },
  'event-3': {
    vi: { title: 'Sự kiện demo khách hàng', note: 'Gặp khách hàng trình bày sản phẩm' },
    en: { title: 'Client Product Demo', note: 'Present prototype to client' },
  },
  'event-4': {
    vi: { title: 'Review tiến độ dự án', note: 'Đánh giá sprint cuối tuần' },
    en: { title: 'Project Sprint Review', note: 'Weekly sprint retrospective' },
  },
  'event-5': {
    vi: { title: 'Triển khai hệ thống', note: 'Kiểm tra môi trường production' },
    en: { title: 'System Deployment', note: 'Verify production environment' },
  },
  'event-6': {
    vi: { title: 'Báo cáo định kỳ', note: 'Cập nhật tiến độ tháng' },
    en: { title: 'Monthly Progress Report', note: 'Update monthly milestones' },
  },
  'event-7': {
    vi: { title: 'Tổng kết tháng', note: 'Đánh giá mục tiêu đạt được' },
    en: { title: 'Monthly Wrap-up', note: 'Evaluate completed goals' },
  },
};

export function localizeDailies(dailies: DailyTemplate[], lang: Language): DailyTemplate[] {
  return dailies.map((item) => {
    const preset = defaultDailyTranslations[item.id];
    if (!preset) return item;
    if (item.title === preset.vi.title || item.title === preset.en.title) {
      return {
        ...item,
        title: preset[lang].title,
        note: preset[lang].note,
      };
    }
    return item;
  });
}

export function localizeEvents(events: EventItem[], lang: Language): EventItem[] {
  return events.map((item) => {
    const preset = defaultEventTranslations[item.id];
    if (!preset) return item;
    if (item.title === preset.vi.title || item.title === preset.en.title) {
      return {
        ...item,
        title: preset[lang].title,
        note: preset[lang].note,
      };
    }
    return item;
  });
}
