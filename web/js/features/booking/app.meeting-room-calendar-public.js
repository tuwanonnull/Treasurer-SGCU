/* Public meeting room calendar viewer */
(function initPublicMeetingRoomCalendar() {
  /* @include ../../core/app.requester-snapshot.js.inc */
  if (window.__sgcuPublicMeetingCalendarInitDone) return;
  window.__sgcuPublicMeetingCalendarInitDone = true;

  const calendarPanel = document.getElementById("meetingPublicCalendar");
  const calendarTitle = document.getElementById("meetingPublicCalendarTitle");
  const stateEl = document.getElementById("meetingPublicCalendarState");
  const prevBtn = document.getElementById("meetingPublicCalendarPrevMonth");
  const nextBtn = document.getElementById("meetingPublicCalendarNextMonth");
  const todayBtn = document.getElementById("meetingPublicCalendarToday");
  const calendarDateJumpEl = document.getElementById("meetingPublicCalendarDateJump");
  const calendarDateJumpLabel = calendarDateJumpEl?.closest(".meeting-calendar-date-jump");

  const dayModalEl = document.getElementById("meetingPublicBookingDayModal");
  const dayModalTitleEl = document.getElementById("meetingPublicBookingDayTitle");
  const dayModalBodyEl = document.getElementById("meetingPublicBookingDayBody");
  const dayModalCloseEl = document.getElementById("meetingPublicBookingDayClose");

  if (!calendarPanel || !calendarTitle || !stateEl) return;

  const appConfig = typeof SGCU_APP_CONFIG === "object" && SGCU_APP_CONFIG ? SGCU_APP_CONFIG : {};
  const firestoreCollections = appConfig.firestore?.collections || {};
  const BOOKING_COLLECTION_NAME = firestoreCollections.meetingRoomBookings || "meetingRoomBookings";
  const ROOM_COLLECTION_NAME = firestoreCollections.meetingRooms || "meetingRooms";
  const HOLIDAY_COLLECTION_NAME = firestoreCollections.meetingRoomHolidays || "meetingRoomHolidays";
  const PUBLIC_BOOKING_LOOKBACK_MONTHS = 1;
  const PUBLIC_BOOKING_LOOKAHEAD_MONTHS = 2;
  const PUBLIC_CALENDAR_REFRESH_MS = 5 * 60 * 1000;
  const DEFAULT_MEETING_ROOMS = [
    { id: "room-1", name: "ห้องประชุม 1 ชั้น 2" },
    { id: "room-2", name: "ห้องประชุม 2 ชั้น 2" },
    { id: "room-3", name: "ห้องประชุม 3 ชั้น 2" }
  ];
  const MONTH_NAMES_TH = [
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม"
  ];
  const DEFAULT_THAI_PUBLIC_HOLIDAYS = [
    { md: "01-01", name: "วันขึ้นปีใหม่" },
    { md: "04-06", name: "วันจักรี" },
    { md: "04-13", name: "วันสงกรานต์" },
    { md: "04-14", name: "วันสงกรานต์" },
    { md: "04-15", name: "วันสงกรานต์" },
    { md: "05-01", name: "วันแรงงานแห่งชาติ" },
    { md: "05-04", name: "วันฉัตรมงคล" },
    { md: "06-03", name: "วันเฉลิมพระชนมพรรษาสมเด็จพระราชินี" },
    { md: "07-28", name: "วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว" },
    { md: "08-12", name: "วันแม่แห่งชาติ" },
    { md: "10-13", name: "วันนวมินทรมหาราช" },
    { md: "10-23", name: "วันปิยมหาราช" },
    { md: "12-05", name: "วันพ่อแห่งชาติ" },
    { md: "12-10", name: "วันรัฐธรรมนูญ" },
    { md: "12-31", name: "วันสิ้นปี" }
  ];

  let firestore = window.sgcuFirestore || {};
  let hasFirestore = false;
  let bookings = [];
  let meetingRooms = [...DEFAULT_MEETING_ROOMS];
  let holidayLookup = new Map();
  let activeDayDate = "";
  let activeRoomId = "";
  let activeBookingId = "";
  let roomsReady = false;
  let requestedWindowStart = "";
  let bookingsReady = false;
  let hasRenderedCalendar = false;
  let bookingLoadError = "";
  let holidaysReady = false;
  let bookingRequestVersion = 0;
  let calendarCursor = new Date();
  const calendarDisplayMode = "week";
  const isMobilePublicCalendar = () => !!window.matchMedia?.("(max-width: 720px)").matches;
  calendarDateJumpLabel?.addEventListener("click", (event) => {
    if (typeof calendarDateJumpEl.showPicker !== "function") return;
    try {
      calendarDateJumpEl.focus();
      calendarDateJumpEl.showPicker();
      // Cancel native activation only after opening the picker successfully.
      event.preventDefault();
    } catch (_error) {
      // Preserve native activation when showPicker is unavailable in this context.
    }
  });
  let unsubscribeBookings = null;
  let publicCalendarRefreshTimer = 0;

  const resolveFirestoreBridge = () => {
    firestore = window.sgcuFirestore || {};
    hasFirestore = !!(
      firestore.db &&
      firestore.collection &&
      firestore.getDocs &&
      firestore.query &&
      firestore.orderBy
    );
    return hasFirestore;
  };

  const normalizeStatus = (status) => {
    const value = (status || "pending").toString().trim().toLowerCase();
    if (
      value === "approved" ||
      value === "rejected" ||
      value === "cancel_requested" ||
      value === "reschedule_requested" ||
      value === "no_show"
    ) {
      return value;
    }
    return "pending";
  };
  const normalizeRequesterProfileType = (value = "") => {
    const text = (value || "").toString().trim().toLowerCase();
    if (text === "affairs" || text === "staff" || text === "personnel" || text === "บุคลากร") return "affairs";
    if (text === "student" || text === "นิสิต") return "student";
    if (text === "admin" || text === "temporary") return text;
    return "";
  };
  const getRequesterProfileTypeLabel = (value = "", snapshot = null) => {
    return requesterSnapshots.label(normalizeRequesterProfileType(value), snapshot);
  };
  const deriveRequesterProfileType = (item = {}) => {
    const explicitType = normalizeRequesterProfileType(requesterSnapshots.read(item.requesterSnapshot)?.profileType || item.requesterProfileType || item.profileType);
    if (explicitType) return explicitType;
    return "";
  };
  const formatRequesterDisplay = (item = {}) => {
    const requester = (item.requester || "").toString().trim() || "-";
    const label = getRequesterProfileTypeLabel(deriveRequesterProfileType(item), item.requesterSnapshot);
    return requester !== "-" && label ? `${requester} (${label})` : requester;
  };

  const getHolidayYears = () => {
    const currentYear = new Date().getFullYear();
    return [currentYear - 1, currentYear, currentYear + 1];
  };

  const buildDefaultHolidayLookup = () => {
    const map = new Map();
    getHolidayYears().forEach((year) => {
      DEFAULT_THAI_PUBLIC_HOLIDAYS.forEach((item) => {
        map.set(`${year}-${item.md}`, item.name);
      });
    });
    return map;
  };

  const refreshHolidayLookup = (customHolidays = []) => {
    holidayLookup = buildDefaultHolidayLookup();
    customHolidays.forEach((item) => {
      if (!item?.date) return;
      const name = (item.name || "").toString().trim() || "วันหยุด";
      holidayLookup.set(item.date, name);
    });
  };

  const escapeText = (text) =>
    String(text || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");

  const normalizeRoomDisplay = (roomId, roomName) =>
    meetingRooms.find((room) => room.id === roomId)?.name || roomName || roomId || "-";

  const toDateKey = (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getPublicBookingWindow = () => {
    const cursorState = getCalendarMonthState(calendarCursor);
    const start = new Date(cursorState.year, cursorState.month - PUBLIC_BOOKING_LOOKBACK_MONTHS, 1);
    const end = new Date(cursorState.year, cursorState.month + PUBLIC_BOOKING_LOOKAHEAD_MONTHS + 1, 0);
    return {
      start: toDateKey(start),
      end: toDateKey(end)
    };
  };

  const formatDate = (dateText = "") => {
    if (!dateText) return "-";
    const parsed = new Date(`${dateText}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateText;
    return parsed.toLocaleDateString("th-TH", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  const formatLongDate = (dateText = "") => {
    if (!dateText) return "-";
    const parsed = new Date(`${dateText}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateText;
    return parsed.toLocaleDateString("th-TH", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  };

  const getHolidayName = (date, dateKey) => {
    const explicit = holidayLookup.get(dateKey);
    if (explicit) return explicit;
    if (date.getDay() === 0) return "วันหยุดสุดสัปดาห์";
    return "";
  };

  const safeStatus = (status) => {
    if (status === "approved") return "approved";
    if (status === "rejected") return "rejected";
    if (status === "cancel_requested") return "cancel_requested";
    if (status === "reschedule_requested") return "reschedule_requested";
    if (status === "no_show") return "no_show";
    return "pending";
  };

  const statusText = (status) => {
    const normalized = safeStatus(status);
    if (normalized === "approved") return "อนุมัติแล้ว";
    if (normalized === "cancel_requested") return "ขอยกเลิก (รออนุมัติ)";
    if (normalized === "reschedule_requested") return "ขอเปลี่ยนห้อง/เวลา (รออนุมัติ)";
    if (normalized === "no_show") return "ไม่ได้เข้าใช้ห้อง";
    if (normalized === "rejected") return "ไม่อนุมัติ / ยกเลิกแล้ว";
    return "รออนุมัติ";
  };

  const statusBadgeClass = (status) => {
    const normalized = safeStatus(status);
    if (normalized === "approved") return "badge-approved";
    if (normalized === "rejected") return "badge-rejected";
    if (normalized === "cancel_requested" || normalized === "reschedule_requested" || normalized === "no_show") {
      return "badge-warning";
    }
    return "badge-pending";
  };

  const calendarStatusClass = (status) => {
    const normalized = safeStatus(status);
    if (normalized === "approved") return "approved";
    if (normalized === "rejected") return "cancelled";
    if (normalized === "cancel_requested" || normalized === "reschedule_requested" || normalized === "no_show") {
      return "cancel-requested";
    }
    return "pending";
  };

  const getCalendarMonthState = (dateLike = new Date()) => {
    const safe = new Date(dateLike);
    return {
      year: safe.getFullYear(),
      month: safe.getMonth(),
      firstDay: new Date(safe.getFullYear(), safe.getMonth(), 1)
    };
  };

  const parseDateTime = (date, time) => {
    const parsed = new Date(`${date || ""}T${time || ""}:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
    return null;
  };

  const sortBookings = (list) =>
    [...list].sort((a, b) => {
      const aTime = parseDateTime(a.date, a.startTime)?.getTime() || Number.MAX_SAFE_INTEGER;
      const bTime = parseDateTime(b.date, b.startTime)?.getTime() || Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

  const setState = (text = "", color = "var(--meeting-load-muted, #6b7280)") => {
    stateEl.textContent = text;
    stateEl.style.color = color;
  };

  const openModal = (modalEl) => {
    if (!modalEl) return;
    modalEl.classList.add("show");
    modalEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("has-modal");
  };

  const closeModal = (modalEl) => {
    if (!modalEl) return;
    modalEl.classList.remove("show");
    modalEl.setAttribute("aria-hidden", "true");
    document.body.classList.remove("has-modal");
  };

  const renderRoomAvailability = (date, items) => {
    if (!bookingsReady || !holidaysReady) return "ยังตรวจสอบช่วงว่างไม่ได้";
    if (getHolidayName(new Date(date + "T00:00:00"), date)) return "ปิดบริการ";
    let hasGap = false;
    let cursor = "00:00";
    for (const item of items) {
      if (item.status === "no_show") continue;
      const start = item.startTime.padStart(5, "0");
      const end = item.endTime.padStart(5, "0");
      const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      if (!validTime.test(start) || !validTime.test(end) || end <= start) return "ยังตรวจสอบช่วงว่างไม่ได้";
      if (start > cursor) hasGap = true;
      if (end > cursor) cursor = end;
    }
    return hasGap || cursor < "23:59" ? "" : "ไม่มีช่วงว่าง";
  };

  const setDayModalBody = (dateText = "") => {
    if (!dayModalBodyEl || !dayModalTitleEl) return;
    const items = sortBookings(bookings.filter((item) => item.date === dateText && item.status !== "rejected" &&
      meetingRooms.some(room => room.id === item.roomId) && (!activeRoomId || (item.roomId === activeRoomId &&
        (dateText >= toDateKey(new Date()) || normalizeStatus(item.status) === "approved"))) &&
      (!activeBookingId || item.id === activeBookingId)));
    const heading = activeBookingId ? "รายละเอียดการจอง" : activeRoomId ? normalizeRoomDisplay(activeRoomId, "") : "รายการจองทุกห้อง";
    dayModalTitleEl.textContent = heading + " · " + formatLongDate(dateText);
    const availability = activeRoomId && !activeBookingId
      ? renderRoomAvailability(dateText, items) : "";
    if (!roomsReady || !bookingsReady || bookingLoadError) {
      dayModalBodyEl.textContent = bookingLoadError ? "โหลดรายการจองไม่สำเร็จ กรุณาลองอีกครั้ง" : "กำลังโหลดรายการจอง…";
      return;
    }

    if (!items.length) {
      dayModalBodyEl.innerHTML = renderListEmptyState(activeRoomId ? "ไม่มีรายการจองของห้องนี้ในวันที่เลือก" : "ไม่มีรายการจองในวันที่เลือก", availability || "เลือกวันอื่นในปฏิทินเพื่อดูรายการจอง", "calendar");
      return;
    }

    dayModalBodyEl.innerHTML = `${availability ? `<p class="section-text-sm">${escapeText(availability)}</p>` : ""}
      <div class="modal-table-wrap meeting-day-modal-table-wrap">
        <table class="modal-table meeting-day-modal-table">
          <thead>
            <tr>
              <th>เวลา</th>
              <th>ห้อง</th>
              <th>ผู้ขอ</th>
              <th>วัตถุประสงค์</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item) => `
                  <tr>
                    <td data-label="เวลา">${escapeText(`${item.startTime || "-"} - ${item.endTime || "-"}`)}</td>
                    <td data-label="ห้อง">${escapeText(normalizeRoomDisplay(item.roomId, item.roomName))}</td>
                    <td data-label="ผู้ขอ">${escapeText(formatRequesterDisplay(item))}</td>
                    <td data-label="วัตถุประสงค์">${escapeText(item.purpose || "-")}</td>
                    <td data-label="สถานะ"><span class="badge ${statusBadgeClass(item.status)}">${escapeText(statusText(item.status))}</span></td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  };

  const openDayModal = (dateText, roomId = "", bookingId = "") => {
    if (!dateText) return;
    activeDayDate = dateText;
    activeRoomId = roomId;
    activeBookingId = bookingId;
    setDayModalBody(dateText);
    openModal(dayModalEl);
    dayModalCloseEl?.focus();
  };

  const renderCalendar = () => {
    const loading = !roomsReady || !bookingsReady;
    calendarPanel.setAttribute("aria-busy", String(loading && !bookingLoadError));
    calendarPanel.inert = loading && hasRenderedCalendar && !bookingLoadError;
    calendarTitle.inert = calendarPanel.inert;
    if (calendarPanel.inert) {
      setState("กำลังอัปเดตปฏิทิน…");
      return;
    }
    if (bookingLoadError) {
      hasRenderedCalendar = false;
      calendarPanel.replaceChildren();
      setState(bookingLoadError, "var(--meeting-load-error, #b91c1c)");
      return;
    }
    hasRenderedCalendar = !loading;
    const selectedMonthStart = getCalendarMonthState(calendarCursor);
    const weekStart = new Date(calendarCursor);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    const isMobileDayView = calendarDisplayMode === "week" && isMobilePublicCalendar();
    const selectedDay = new Date(calendarCursor);
    selectedDay.setHours(0, 0, 0, 0);
    if (calendarDateJumpEl) calendarDateJumpEl.value = toDateKey(selectedDay);
    const periodStart = calendarDisplayMode === "week" ? (isMobileDayView ? selectedDay : weekStart) : selectedMonthStart.firstDay;
    const periodEnd = calendarDisplayMode === "week" ? (isMobileDayView ? selectedDay : weekEnd) : new Date(selectedMonthStart.year, selectedMonthStart.month + 1, 0);
    const todayKey = toDateKey(new Date());
    const periodBookings = bookings
      .filter((item) => {
        if (!item.date || item.status === "rejected") return false;
        if (item.date < toDateKey(new Date()) && normalizeStatus(item.status) !== "approved") return false;
        const date = new Date(`${item.date}T00:00:00`);
        if (Number.isNaN(date.getTime())) return false;
        return date >= periodStart && date <= periodEnd;
      })
      .reduce((acc, item) => {
        if (!acc[item.date]) acc[item.date] = [];
        acc[item.date].push(item);
        return acc;
      }, {});

    Object.values(periodBookings).forEach((items) => {
      items.sort((a, b) => (a.startTime || "00:00").localeCompare(b.startTime || "00:00"));
    });

    calendarTitle.textContent = calendarDisplayMode === "week"
      ? (isMobileDayView
        ? selectedDay.toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
        : `สัปดาห์ ${weekStart.toLocaleDateString("th-TH", { day: "numeric", month: "short" })} – ${weekEnd.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })}`)
      : `${MONTH_NAMES_TH[selectedMonthStart.month]} ${selectedMonthStart.year}`;

    if (isMobileDayView) calendarTitle.innerHTML = `<button type="button" class="meeting-day-title-action meeting-calendar-period-title" aria-haspopup="dialog" data-day-list="${toDateKey(selectedDay)}">${escapeText(calendarTitle.textContent)}</button>`;
    const cells = [];
    if (calendarDisplayMode === "week") {
      const comparisonDates = Array.from({ length: isMobileDayView ? 1 : 7 }, (_, offset) => {
        const date = new Date(isMobileDayView ? selectedDay : weekStart);
        date.setDate(date.getDate() + offset);
        return date;
      });
      const visibleRooms = meetingRooms;
      cells.push('<div class="meeting-week-corner">ห้อง / วัน</div>');
      comparisonDates.forEach((date) => {
        const dateKey = toDateKey(date);
        const holidayName = getHolidayName(date, dateKey);
        cells.push(`<button type="button" data-day-list="${dateKey}" aria-label="ดูรายการจองทุกห้อง ${escapeText(formatLongDate(dateKey))}" class="meeting-week-date${dateKey === todayKey ? " is-today" : ""}${holidayName ? " is-holiday" : ""}"><span>${date.toLocaleDateString("th-TH", { weekday: "short" })}</span><strong>${date.toLocaleDateString("th-TH", { day: "numeric", month: "short" })}</strong>${dateKey === todayKey ? '<small>วันนี้</small>' : ""}${holidayName ? `<small class="meeting-week-holiday" title="${escapeText(holidayName)}">วันหยุด</small>` : ""}</button>`);
      });
      visibleRooms.forEach((room) => {
        cells.push(`<div class="meeting-week-room"><strong>${escapeText(room.name)}</strong></div>`);
        comparisonDates.forEach((date) => {
          if (loading) {
            cells.push('<div class="meeting-week-slot meeting-calendar-skeleton" aria-hidden="true"><span class="staff-request-skeleton-line"></span><span class="staff-request-skeleton-line is-short"></span></div>');
            return;
          }
          const dateKey = toDateKey(date);
          const holidayName = getHolidayName(date, dateKey);
          const items = (periodBookings[dateKey] || []).filter((item) => item.roomId === room.id);
          const slotStatus = meetingRoomSlotStatus(holidayName, items.length, dateKey < todayKey);
          const visibleItems = isMobileDayView ? items : items.slice(0, 3);
          const overflow = renderMeetingRoomOverflow(items.length - visibleItems.length);
          const events = visibleItems.map((item) => `<button type="button" class="calendar-event ${calendarStatusClass(item.status)}" data-booking-id="${escapeText(item.id)}" title="${escapeText(`${room.name} · ${item.startTime || "-"}-${item.endTime || "-"} · ${formatRequesterDisplay(item)}`)}">${escapeText(`${item.startTime || "-"}–${item.endTime || "-"}`)}</button>`).join("");
          cells.push(`<div class="meeting-week-slot calendar-day${dateKey === todayKey ? " calendar-day-today" : ""}${holidayName ? " calendar-day-holiday" : ""}${items.length ? " calendar-day-has-events" : " is-available"}" data-date="${dateKey}" data-day-label="${escapeText(date.toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" }))}" data-room-id="${escapeText(room.id)}">${holidayName ? `<span class="meeting-week-holiday-label">${escapeText(holidayName)}</span>` : ""}<button type="button" class="meeting-room-cell-action ${slotStatus.className}" aria-label="ดูตาราง ${escapeText(room.name)}">${slotStatus.content}</button>${events}${overflow}</div>`);
        });
      });
      calendarPanel.classList.add("is-week-view", "meeting-week-matrix");
      calendarPanel.closest(".calendar-grid-scroll")?.classList.add("is-week-matrix");
    } else {
      for (let i = 0; i < selectedMonthStart.firstDay.getDay(); i += 1) cells.push('<div class="calendar-day calendar-day-empty"></div>');
      const datesToRender = [];
      const daysInMonth = new Date(selectedMonthStart.year, selectedMonthStart.month + 1, 0).getDate();
      for (let day = 1; day <= daysInMonth; day += 1) datesToRender.push(new Date(selectedMonthStart.year, selectedMonthStart.month, day));
      datesToRender.forEach((date) => {
      const day = date.getDate();
      const dateKey = toDateKey(date);
      const items = periodBookings[dateKey] || [];
      const visibleItems = items;
      const isToday = dateKey === todayKey;
      const holidayName = getHolidayName(date, dateKey);
      const isHoliday = !!holidayName;

      const eventRows = visibleItems
        .map((item) => {
          const roomName = normalizeRoomDisplay(item.roomId, item.roomName);
          const label = `${item.startTime || "-"}-${item.endTime || "-"} ${roomName}`;
          return `<div class="calendar-event ${calendarStatusClass(item.status)}" title="${escapeText(
            `${roomName} · ${item.startTime || "-"}-${item.endTime || "-"} · ${formatRequesterDisplay(item)}`
          )}">${escapeText(label)}</div>`;
        })
        .join("");

      const classes = ["calendar-day"];
      if (isToday) classes.push("calendar-day-today");
      if (items.length) classes.push("calendar-day-has-events");
      if (isHoliday) classes.push("calendar-day-holiday");

      cells.push(`
        <div class="${classes.join(" ")}" data-date="${dateKey}">
          <div class="calendar-day-header">
            ${day}
            ${isToday ? '<span class="calendar-today-pill">วันนี้</span>' : ""}
            ${isHoliday ? `<span class="calendar-holiday-pill" title="${escapeText(holidayName)}">วันหยุด</span>` : ""}
          </div>
          ${eventRows}
        </div>
      `);
      });
      while (cells.length < 42) cells.push('<div class="calendar-day calendar-day-empty"></div>');
      calendarPanel.classList.remove("meeting-week-matrix");
      calendarPanel.closest(".calendar-grid-scroll")?.classList.remove("is-week-matrix");
    }

    calendarPanel.classList.toggle("is-week-view", calendarDisplayMode === "week");
    calendarPanel.innerHTML = cells.join("");
    animateCalendarPeriod(calendarPanel, periodStart);

    if (loading) {
      setState("กำลังโหลดปฏิทิน…");
      return;
    }
    const visibleCount = bookings.filter((item) => item.status !== "rejected").length;
    const monthVisibleCount = Object.values(periodBookings).reduce(
      (sum, items) => sum + (Array.isArray(items) ? items.length : 0),
      0
    );
    const latestBooking = sortBookings(bookings).slice(-1)[0];
    const latestText = latestBooking
      ? ` • อัปเดตล่าสุด ${formatDate(latestBooking.date)} ${latestBooking.startTime || "-"}-${latestBooking.endTime || "-"}`
      : "";
    setState(
      `${isMobileDayView ? "วันนี้" : "สัปดาห์นี้"} ${monthVisibleCount} รายการ • ทั้งหมด ${visibleCount} รายการ${latestText}`
    );
  };

  const subscribeRooms = async (manual = false) => {
    const colRef = firestore.collection(firestore.db, ROOM_COLLECTION_NAME);
    try {
      const snapshot = await (manual ? firestore.getDocsFromServer : firestore.getDocs)(colRef);
      const loadedRooms = snapshot.docs
        .map((docItem) => {
          const data = requesterSnapshots.bookingData(docItem.data() || {});
          const name = (data.name || "").toString().trim();
          if (!name) return null;
          return {
            id: docItem.id,
      requesterSnapshot: requesterSnapshots.read(data.requesterSnapshot),            name,
            bookingAccess: data.bookingAccess === "staff_only" ? "staff_only" : "public"
          };
        })
        .filter(Boolean)
        .filter((room) => room.bookingAccess !== "staff_only")
        .sort((a, b) => a.name.localeCompare(b.name, "th"));

      meetingRooms = loadedRooms.length ? loadedRooms : [...DEFAULT_MEETING_ROOMS];
    } catch (error) {
      if (manual) throw error;
      meetingRooms = [...DEFAULT_MEETING_ROOMS];
    }
    roomsReady = true;
    renderCalendar();
    if (activeDayDate) setDayModalBody(activeDayDate);
  };

  const subscribeHolidays = async (manual = false) => {
    const colRef = firestore.collection(firestore.db, HOLIDAY_COLLECTION_NAME);
    const q = firestore.query(colRef, firestore.orderBy("date", "asc"));
    try {
      const snapshot = await (manual ? firestore.getDocsFromServer : firestore.getDocs)(q);
      const custom = snapshot.docs
        .map((docItem) => {
          const data = requesterSnapshots.bookingData(docItem.data() || {});
          const date = (data.date || "").toString().trim();
          if (!date) return null;
          return {
            date,
            name: (data.name || "วันหยุด").toString().trim() || "วันหยุด"
          };
        })
        .filter(Boolean);
      holidaysReady = true;
      refreshHolidayLookup(custom);
    } catch (error) {
      if (manual) throw error;
      holidaysReady = false;
      refreshHolidayLookup([]);
    }
    renderCalendar();
    if (activeDayDate) setDayModalBody(activeDayDate);
  };

  const subscribeBookings = async (manual = false) => {
    if (typeof unsubscribeBookings === "function") {
      try {
        unsubscribeBookings();
      } catch (_) {
        // ignore unsubscribe errors
      }
      unsubscribeBookings = null;
    }
    if (!resolveFirestoreBridge()) return;
    const windowRange = getPublicBookingWindow();
    if (requestedWindowStart !== windowRange.start) bookingsReady = false;
    requestedWindowStart = windowRange.start;
    const colRef = firestore.collection(firestore.db, BOOKING_COLLECTION_NAME);
    const version = ++bookingRequestVersion;
    bookingLoadError = "";
    if (!bookingsReady) renderCalendar();
    const showLoadError = (message) => {
      if (manual) throw Error(message);
      if (version !== bookingRequestVersion) return;
      bookingsReady = false;
      bookingLoadError = message;
      renderCalendar();
      if (activeDayDate) setDayModalBody(activeDayDate);
    };
    if (activeDayDate) setDayModalBody(activeDayDate);
    const handleSnapshot = (snapshot) => {
      if (version !== bookingRequestVersion) return;
      bookingsReady = true;
      bookings = snapshot.docs.map((docItem) => {
        const data = requesterSnapshots.bookingData(docItem.data() || {});
        const normalizedStatus = normalizeStatus(data.status);
        return {
          id: docItem.id,
          requesterSnapshot: requesterSnapshots.read(data.requesterSnapshot),
          roomId: data.roomId || "",
          roomName: data.roomName || "",
          date: data.date || "",
          startTime: data.startTime || "",
          endTime: data.endTime || "",
          requester: data.requester || "",
          requesterProfileType: normalizeRequesterProfileType(data.requesterProfileType || data.profileType),
          requesterEmail: (data.requesterEmail || "").toString().trim().toLowerCase(),
          purpose: data.purpose || "",
          status: normalizedStatus
        };
      });
      renderCalendar();
      if (activeDayDate) setDayModalBody(activeDayDate);
    };
    const loadFallback = async () => {
      const snapshot = await (manual ? firestore.getDocsFromServer : firestore.getDocs)(colRef);
      handleSnapshot(snapshot);
    };
    if (!firestore.where) {
      try {
        await loadFallback();
      } catch (_) {
        showLoadError("โหลดข้อมูลการจองไม่สำเร็จในขณะนี้");
      }
      return;
    }
    const q = firestore.query(
      colRef,
      firestore.where("date", ">=", windowRange.start),
      firestore.where("date", "<=", windowRange.end),
      firestore.orderBy("date", "asc")
    );
    try {
      const snapshot = await (manual ? firestore.getDocsFromServer : firestore.getDocs)(q);
      handleSnapshot(snapshot);
    } catch (err) {
      const code = (err?.code || "").toString().trim();
      if (code === "permission-denied") {
        showLoadError("ไม่สามารถอ่านข้อมูลได้: โปรดเปิดสิทธิ์อ่านปฏิทินใน Firestore Rules");
        return;
      }
      try {
        await loadFallback();
      } catch (_) {
        showLoadError("โหลดข้อมูลการจองไม่สำเร็จในขณะนี้");
      }
    }
  };

  window.sgcuPullRefresh?.register("meeting-room-calendar", () =>
    Promise.all([subscribeRooms(true), subscribeHolidays(true), subscribeBookings(true)]), resolveFirestoreBridge);

  const refreshPublicCalendarData = () => {
    void subscribeRooms();
    void subscribeBookings();
    void subscribeHolidays();
  };

  const schedulePublicCalendarRefresh = () => {
    if (publicCalendarRefreshTimer) window.clearInterval(publicCalendarRefreshTimer);
    publicCalendarRefreshTimer = window.setInterval(refreshPublicCalendarData, PUBLIC_CALENDAR_REFRESH_MS);
  };

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      calendarCursor = calendarDisplayMode === "week" ? new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), calendarCursor.getDate() - (isMobilePublicCalendar() ? 1 : 7)) : new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
      subscribeBookings();
      renderCalendar();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      calendarCursor = calendarDisplayMode === "week" ? new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), calendarCursor.getDate() + (isMobilePublicCalendar() ? 1 : 7)) : new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
      subscribeBookings();
      renderCalendar();
    });
  }

  if (todayBtn) {
    todayBtn.addEventListener("click", () => {
      const now = new Date();
      calendarCursor = calendarDisplayMode === "week" ? now : new Date(now.getFullYear(), now.getMonth(), 1);
      subscribeBookings();
      renderCalendar();
    });
  }

  const syncPublicCalendarResponsiveMode = () => {
    const previousLabel = isMobilePublicCalendar() ? "วันก่อน" : "สัปดาห์ก่อน";
    const nextLabel = isMobilePublicCalendar() ? "วันถัดไป" : "สัปดาห์ถัดไป";
    const previousText = prevBtn?.querySelector(".meeting-calendar-nav-text");
    const nextText = nextBtn?.querySelector(".meeting-calendar-nav-text");
    if (previousText) previousText.textContent = previousLabel;
    if (nextText) nextText.textContent = nextLabel;
    prevBtn?.setAttribute("aria-label", previousLabel);
    nextBtn?.setAttribute("aria-label", nextLabel);
    renderCalendar();
  };
  window.matchMedia?.("(max-width: 720px)").addEventListener?.("change", syncPublicCalendarResponsiveMode);
  syncPublicCalendarResponsiveMode();
  calendarDateJumpEl?.addEventListener("change", () => {
    const nextDate = new Date(`${calendarDateJumpEl.value}T00:00:00`);
    if (Number.isNaN(nextDate.getTime())) return;
    calendarCursor = nextDate;
    subscribeBookings();
    renderCalendar();
  });

  calendarTitle.addEventListener("click", event => {
    const day = event.target.closest("[data-day-list]");
    if (day) openDayModal(day.dataset.dayList);
  });
  calendarPanel.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const header = target.closest("[data-day-list]");
    if (header) { openDayModal(header.dataset.dayList); return; }
    const dayCard = target.closest(".calendar-day[data-date]");
    if (!dayCard || !dayCard.dataset.date) return;
    openDayModal(dayCard.dataset.date, dayCard.dataset.roomId, target.closest("[data-booking-id]")?.dataset.bookingId);
  });

  if (dayModalCloseEl) {
    dayModalCloseEl.addEventListener("click", () => {
      closeModal(dayModalEl);
      activeDayDate = "";
    });
  }

  if (dayModalEl) {
    dayModalEl.addEventListener("click", (event) => {
      if (event.target === dayModalEl) {
        closeModal(dayModalEl);
        activeDayDate = "";
      }
    });
  }

  refreshHolidayLookup([]);
  renderCalendar();

  if (!resolveFirestoreBridge()) {
    setState("กำลังเชื่อมต่อข้อมูล...");
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (resolveFirestoreBridge()) {
        window.clearInterval(timer);
        refreshPublicCalendarData();
        schedulePublicCalendarRefresh();
        return;
      }
      if (Date.now() - start > 15000) {
        window.clearInterval(timer);
        bookingLoadError = "ไม่สามารถเชื่อมต่อ Firestore ได้";
        renderCalendar();
        if (activeDayDate) setDayModalBody(activeDayDate);
      }
    }, 300);
    return;
  }

  refreshPublicCalendarData();
  schedulePublicCalendarRefresh();
})();
