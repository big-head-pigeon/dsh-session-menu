/**
 * Client half: session context menu enhancements, the status dot at the start of a session row, the in-row
 * delete button, and the permanent delete confirmation dialog.
 *
 * The shape must be the lazy CJS factory the loader requires: no ESM / JSX, and the only requirable packages
 * are react and ui-primitives from the seed table.
 */
window.__ModuleLoader__.load({
	id: "dsh-session-menu",
	factory(require) {
		var module = { exports: {} };
		var exports = module.exports;

		const React = require("react");
		const primitives = require("@deepseek-ai/dsh-client-ui-primitives");

		/** React element factory (this file cannot use JSX). */
		const h = React.createElement;
		/** The dialog footer needs two sibling buttons, so they are wrapped in a Fragment. */
		const Fragment = React.Fragment;

		/** Package name: both the module id and the package of the Remote contribution. */
		const PKG = "dsh-session-menu";
		/** Locale namespace. */
		const NS = "session-menu";
		/** Host Remote service key (also the wire namespace). */
		const REMOTE_NS = "sessionMenu";

		/** Chinese strings. */
		const zh = {
			"menu.markUnread": "标记为未读",
			"menu.markRead": "标记为已读",
			"menu.copyId": "复制会话 ID",
			"menu.copyPath": "复制工作目录",
			"menu.exportGroup": "导出会话",
			"menu.exportCopyMarkdown": "复制为 Markdown",
			"menu.exportMarkdown": "导出 .md",
			"menu.exportHtml": "导出 HTML",
			"menu.exportPrint": "打印（存 PDF）",
			"menu.reveal": "在文件管理器中显示",
			"menu.revealFinder": "在访达中显示",
			"menu.revealExplorer": "在文件资源管理器中显示",
			"menu.copy": "复制",
			"menu.openWithTitle": "打开方式",
			"menu.openWith": "用 {name} 打开",
			"menu.delete": "永久删除会话",
			"menu.deleteArchived": "删除所有已归档会话",
			"menu.deleteArchivedCount": "删除所有已归档会话（{n} 个）",
			"project.pin": "置顶项目",
			"project.unpin": "取消置顶",
			"project.edit": "编辑项目…",
			"project.markAllRead": "全部标为已读",
			"project.archiveAll": "全部归档…",
			"project.remove": "移除项目…",
			"project.removeTitle": "要移除项目？",
			"project.removeDesc": "将把“{name}”从项目列表中移除。文件夹与会话记录都会保留，它的会话会显示在“未分组”下；重新添加这个文件夹就能恢复。",
			"project.removeConfirm": "移除项目",
			"project.archiveTitle": "要归档全部会话？",
			"project.archiveDesc": "将归档“{name}”下的 {n} 个会话，正在运行的会话会先停止。归档的会话不再显示在项目下，之后可以取消归档。",
			"project.archiveConfirm": "全部归档",
			"project.archiveFailed": "有 {failed} / {total} 个会话没能归档",
			"project.editTitle": "编辑项目",
			"project.editDesc": "修改项目名称与源文件夹。",
			"project.name": "项目名称",
			"project.folders": "源文件夹",
			"project.primary": "主要",
			"project.setPrimary": "设为主要",
			"project.addFolder": "添加文件夹",
			"project.folderHint": "主文件夹是会话运行的工作目录，切换主文件夹会把项目改挂到新文件夹上；其余文件夹只是这里的记录。",
			"project.primaryConfirm": "切换主文件夹？",
			"project.primaryConfirmAction": "切换",
			"project.primaryTaken": "这个文件夹已经属于另一个项目",
			"project.oldTitleSuffix": "（旧）",
			"project.folderDuplicate": "这个文件夹已经在列表里了",
			"project.nameRequired": "项目名称不能为空",
			"project.save": "保存",
			"project.saving": "正在保存…",
			"project.cancel": "取消",
			"project.busy": "正在处理…",
			"project.failedWith": "操作失败：{message}",
			"project.unavailable": "项目服务还没准备好，请刷新界面后重试。",
			"project.revealFolder": "在文件管理器中显示这个文件夹",
			"project.removeFolder": "从列表里去掉这个文件夹",
			"settings.projectMenu.label": "项目菜单",
			"settings.projectMenu.hint": "把项目行右侧的 ⋯ 换成置顶、编辑项目、归档与移除，并管理额外的源文件夹。",
			"shelf.title": "置顶",
			"shelf.projects": "项目",
			"shelf.fold": "折叠置顶",
			"shelf.unfold": "展开置顶",
			"shelf.untitled": "未命名会话",
			"shelf.now": "刚刚",
			"shelf.minutes": "{n} 分钟",
			"shelf.hours": "{n} 小时",
			"shelf.days": "{n} 天",
			"shelf.actions": "项目操作",
			"shelf.actionsNamed": "{name}的更多操作",
			"shelf.unpin": "取消置顶",
			"shelf.running": "进行中",
			"shelf.waiting": "等待你的输入",
			"shelf.done": "已完成",
			"shelf.sort": "置顶排序",
			"shelf.sortRecent": "最近更新",
			"shelf.sortManual": "手动排序",
			"shelf.foldWorkspaces": "折叠工作区",
			"shelf.unfoldWorkspaces": "展开工作区",
			"relink.button": "重新链接未分组的会话",
			"relink.title": "重新链接会话",
			"relink.desc": "这些会话不在任何项目里（原文件夹可能已经改名或删除）。选一个项目文件夹，把它们接回去。",
			"relink.listTitle": "待链接的会话",
			"relink.source": "会话来源",
			"relink.allSources": "全部未分组会话（{n}）",
			"relink.target": "链接到",
			"relink.choose": "选择一个项目…",
			"relink.noTargetPath": "还没有选择文件夹",
			"relink.noFolder": "原文件夹已不存在",
			"relink.otherFolder": "选择其他文件夹…",
			"relink.untitled": "未命名会话",
			"relink.empty": "现在没有落在「未分组」里的会话。",
			"relink.confirmCount": "重新链接 {n} 个会话",
			"relink.busy": "正在重新链接…",
			"relink.done": "已重新链接 {linked} 个会话",
			"relink.failed": "{failed} 个会话没能链接",
			"relink.failedShort": "重新链接失败",
			"relink.noTarget": "先选一个文件夹再重新链接",
			"relink.unavailable": "宿主接口还没准备好，请重启 DSH 后再试。",
			"host.workspaceUnavailable": "当前宿主无法移动会话，请升级 DSH 后再试。",
			"host.workspaceCreateFailed": "宿主拒绝在这个文件夹上建项目。",
			"host.relinkFailed": "有会话没能重新链接。",
			"hover.unread": "已标记为未读",
			"hover.copyError": "复制报错",
			"hover.copied": "已复制",
			"status.unread": "未读",
			"status.error": "上次运行出错",
			"status.errorWith": "上次运行出错：{message}",
			"delete.title": "要删除会话？",
			"delete.desc": "将永久删除该会话及其子智能体会话，磁盘上的会话日志一并删除。此操作无法撤销。",
			"delete.cancel": "取消",
			"delete.confirm": "删除",
			"delete.pending": "正在删除…",
			"delete.archivedTitle": "要删除所有已归档会话？",
			"delete.archivedDesc": "将永久删除全部 {n} 个已归档会话及其子智能体会话，磁盘上的会话日志一并删除。此操作无法撤销。",
			"delete.archivedConfirm": "全部删除",
			"delete.archivedPending": "正在删除…",
			"delete.archivedPartial": "已删除 {done} 个，{failed} 个失败。",
			"delete.partial": "会话已删除，但有 {failed} 个子会话未能删除。",
			"delete.unavailable": "删除服务未就绪，请刷新界面后重试。",
			"delete.failedWith": "删除失败：{message}",
			"open.failed": "打开失败",
			"open.failedWith": "打开失败：{message}",
			"open.unavailable": "打开服务未就绪，请刷新界面后重试。",
			"export.empty": "这个会话还没有可导出的消息",
			"export.copiedTitle": "已复制为 Markdown",
			"export.copiedDesc": "已复制 {messages} 条消息（{characters} 字）到剪贴板。",
			"export.doneTitle": "会话已导出",
			"export.doneDesc": "已写入 {path}（{messages} 条消息）。",
			"export.failedWith": "导出失败：{message}",
			"export.unavailable": "导出服务未就绪，请刷新界面后重试。",
			"export.title": "导出会话",
			"export.loading": "正在读取会话记录…",
			"export.selected": "已选 {selected} / {total} 条消息",
			"export.rangeAll": "全选",
			"export.range10": "最近 10 条",
			"export.range30": "最近 30 条",
			"export.range50": "最近 50 条",
			"export.rangeNone": "全不选",
			"export.destination": "保存到",
			"export.destinationDefault": "下载文件夹",
			"export.chooseFolder": "选择文件夹…",
			"export.pickerUnavailable": "当前环境没有文件夹选择器，文件会存到下载文件夹。",
			"export.format": "格式",
			"export.actionCopy": "复制",
			"export.actionSave": "导出",
			"export.actionPrint": "打印",
			"export.noneSelected": "至少勾选一条消息",
			"export.avatarUser": "我",
			"export.avatarAssistant": "AI",
			"export.copyLabel": "复制",
			"export.copiedLabel": "已复制",
			"export.metaSession": "会话",
			"export.metaCwd": "工作目录",
			"export.metaExported": "导出时间",
			"export.metaMessages": "消息条数",
			"export.roleUser": "我",
			"export.roleAssistant": "助手",
			"menu.exportPanel": "在面板中选择消息…",
			"select.mode": "选择模式",
			"select.count": "已选 {n} / {total} 条",
			"select.all": "全选",
			"select.allHint": "只覆盖已经加载的消息",
			"select.none": "全不选",
			"select.through": "选到此处",
			"select.throughHint": "选中从顶部到当前滚动位置的全部消息",
			"select.export": "导出 {n} 条",
			"select.cancel": "退出选择",
			"select.toggle": "选择这条消息",
			"select.nothing": "先勾选要导出的消息",
			"select.unresolved": "勾选的消息没能对上会话记录，退出选择后重试",
			"select.notOpen": "先打开这个会话，再进入选择模式",
			"host.sessionIdRequired": "没有拿到会话 ID",
			"host.sessionIdsRequired": "没有拿到要删除的会话列表",
			"host.pathUnverified": "这个目录在宿主文件系统里对不上（路径没过校验）",
			"host.applicationRequired": "没有指定要用哪个应用打开",
			"host.batchFailed": "一个会话都没删掉",
			"host.removeFailed": "删不掉：日志目录还在磁盘上",
			"host.exportNameInvalid": "这个文件名不能用",
			"host.exportPathInvalid": "这个保存位置不能用",
			"host.exportWriteFailed": "写不进导出目录",
			"host.revealFailed": "没能在文件管理器里选中它",
			"app.finder": "访达",
			"app.terminal": "终端",
			"app.explorer": "文件资源管理器",
			"app.windowsTerminal": "Windows 终端",
			"app.commandPrompt": "命令提示符",
			"app.powershell": "Windows PowerShell",
			"settings.title": "会话菜单",
			"settings.markUnread.label": "标记未读",
			"settings.markUnread.hint": "标成未读后行首亮蓝点，重新打开会话就消失",
			"settings.copy.label": "复制",
			"settings.copy.hint": "把会话 ID 或工作目录复制到剪贴板",
			"settings.export.label": "导出会话",
			"settings.export.hint": "先预览并勾选消息、再选保存位置，可存成 Markdown / HTML 或打印成 PDF",
			"settings.reveal.label": "在文件管理器中显示",
			"settings.reveal.hint": "在文件管理器里打开会话目录并选中它",
			"settings.openWith.label": "打开方式",
			"settings.openWith.hint": "用本机的编辑器或终端打开会话目录",
			"settings.delete.label": "永久删除会话",
			"settings.delete.hint": "从磁盘上删掉日志文件，子会话一起删",
			"settings.deleteArchived.label": "删除所有已归档会话",
			"settings.deleteArchived.hint": "一次清空所有已归档会话的日志文件",
			"settings.statusDots.label": "状态点",
			"settings.statusDots.hint": "行首显示未读与报错状态的小圆点",
			"settings.hoverInfo.label": "悬浮卡",
			"settings.hoverInfo.hint": "鼠标停在会话行上，显示工作目录和上次报错",
			"settings.expand": "展开",
			"settings.collapse": "折叠",
			"settings.childLocked": "{name} 关闭时不可用",
			"settings.appsUnavailable": "暂时读不到可用应用",
			"close": "关闭"
		};

		/** English strings. */
		const en = {
			"menu.markUnread": "Mark as unread",
			"menu.markRead": "Mark as read",
			"menu.copyId": "Copy session ID",
			"menu.copyPath": "Copy working directory",
			"menu.exportGroup": "Export session",
			"menu.exportCopyMarkdown": "Copy as Markdown",
			"menu.exportMarkdown": "Export .md",
			"menu.exportHtml": "Export HTML",
			"menu.exportPrint": "Print (save as PDF)",
			"menu.reveal": "Show in File Manager",
			"menu.revealFinder": "Reveal in Finder",
			"menu.revealExplorer": "Show in File Explorer",
			"menu.copy": "Copy",
			"menu.openWithTitle": "Open with",
			"menu.openWith": "Open with {name}",
			"menu.delete": "Delete session",
			"menu.deleteArchived": "Delete all archived sessions",
			"menu.deleteArchivedCount": "Delete all archived sessions ({n})",
			"project.pin": "Pin project",
			"project.unpin": "Unpin project",
			"project.edit": "Edit project…",
			"project.markAllRead": "Mark all as read",
			"project.archiveAll": "Archive all…",
			"project.remove": "Remove project…",
			"project.removeTitle": "Remove this project?",
			"project.removeDesc": "This removes “{name}” from the project list. The folder and every session stay on disk; its sessions move to “Ungrouped”, and adding the folder again restores them.",
			"project.removeConfirm": "Remove project",
			"project.archiveTitle": "Archive every session?",
			"project.archiveDesc": "This archives {n} sessions under “{name}” and stops the ones still running. Archived sessions leave the project and can be unarchived later.",
			"project.archiveConfirm": "Archive all",
			"project.archiveFailed": "{failed} of {total} sessions could not be archived",
			"project.editTitle": "Edit project",
			"project.editDesc": "Change the project name and its source folders.",
			"project.name": "Project name",
			"project.folders": "Source folders",
			"project.primary": "Primary",
			"project.setPrimary": "Set as primary",
			"project.addFolder": "Add folder",
			"project.folderHint": "The primary folder is the working directory its sessions run in; switching it re-registers the project on the new folder. The other folders are notes kept here.",
			"project.primaryConfirm": "Switch the primary folder?",
			"project.primaryConfirmAction": "Switch",
			"project.primaryTaken": "That folder already belongs to another project",
			"project.oldTitleSuffix": " (old)",
			"project.folderDuplicate": "That folder is already in the list",
			"project.nameRequired": "The project name cannot be empty",
			"project.save": "Save",
			"project.saving": "Saving…",
			"project.cancel": "Cancel",
			"project.busy": "Working…",
			"project.failedWith": "Failed: {message}",
			"project.unavailable": "The project service is not ready yet; refresh the page and try again.",
			"project.revealFolder": "Reveal this folder in the file manager",
			"project.removeFolder": "Drop this folder from the list",
			"settings.projectMenu.label": "Project menu",
			"settings.projectMenu.hint": "Turns the ⋯ on a project row into pin, edit project, archive and remove, and manages extra source folders.",
			"shelf.title": "Pinned",
			"shelf.projects": "Projects",
			"shelf.fold": "Collapse pinned",
			"shelf.unfold": "Expand pinned",
			"shelf.untitled": "Untitled session",
			"shelf.now": "Just now",
			"shelf.minutes": "{n}m",
			"shelf.hours": "{n}h",
			"shelf.days": "{n}d",
			"shelf.actions": "Project actions",
			"shelf.actionsNamed": "More actions for {name}",
			"shelf.unpin": "Unpin session",
			"shelf.running": "Running",
			"shelf.waiting": "Waiting for you",
			"shelf.done": "Done",
			"shelf.sort": "Pinned order",
			"shelf.sortRecent": "Recently updated",
			"shelf.sortManual": "Manual order",
			"shelf.foldWorkspaces": "Collapse workspaces",
			"shelf.unfoldWorkspaces": "Expand workspaces",
			"relink.button": "Relink ungrouped sessions",
			"relink.title": "Relink sessions",
			"relink.desc": "These sessions belong to no project (their folder may have been renamed or removed). Pick a project folder to move them into.",
			"relink.listTitle": "Sessions to relink",
			"relink.source": "Sessions from",
			"relink.allSources": "All ungrouped sessions ({n})",
			"relink.target": "Relink to",
			"relink.choose": "Choose a project…",
			"relink.noTargetPath": "No folder chosen yet",
			"relink.noFolder": "the original folder is gone",
			"relink.otherFolder": "Choose another folder…",
			"relink.untitled": "Untitled session",
			"relink.empty": "Nothing is stranded in “Ungrouped” right now.",
			"relink.confirmCount": "Relink {n} session(s)",
			"relink.busy": "Relinking…",
			"relink.done": "Relinked {linked} session(s)",
			"relink.failed": "{failed} session(s) could not be relinked",
			"relink.failedShort": "Relinking failed",
			"relink.noTarget": "Choose a folder before relinking",
			"relink.unavailable": "The host endpoint is not ready; restart DSH and try again.",
			"host.workspaceUnavailable": "This host cannot move sessions; update DSH and try again.",
			"host.workspaceCreateFailed": "The host refused to create a project on that folder.",
			"host.relinkFailed": "Some sessions could not be relinked.",
			"hover.unread": "Marked as unread",
			"hover.copyError": "Copy error",
			"hover.copied": "Copied",
			"status.unread": "Unread",
			"status.error": "Last run failed",
			"status.errorWith": "Last run failed: {message}",
			"delete.title": "Delete this session?",
			"delete.desc": "This permanently deletes the session and its subagent sessions, including the session log on disk. This cannot be undone.",
			"delete.cancel": "Cancel",
			"delete.confirm": "Delete",
			"delete.pending": "Deleting…",
			"delete.archivedTitle": "Delete all archived sessions?",
			"delete.archivedDesc": "This permanently deletes all {n} archived sessions and their subagent sessions, including the session logs on disk. This cannot be undone.",
			"delete.archivedConfirm": "Delete all",
			"delete.archivedPending": "Deleting…",
			"delete.archivedPartial": "Deleted {done}, {failed} failed.",
			"delete.partial": "Session deleted, but {failed} sub-session(s) could not be deleted.",
			"delete.unavailable": "The delete service is not ready yet; refresh and try again.",
			"delete.failedWith": "Delete failed: {message}",
			"open.failed": "Could not open",
			"open.failedWith": "Could not open: {message}",
			"open.unavailable": "The open service is not ready yet; refresh and try again.",
			"export.empty": "This session has no messages to export yet.",
			"export.copiedTitle": "Copied as Markdown",
			"export.copiedDesc": "Copied {messages} messages ({characters} characters) to the clipboard.",
			"export.doneTitle": "Session exported",
			"export.doneDesc": "Written to {path} ({messages} messages).",
			"export.failedWith": "Export failed: {message}",
			"export.unavailable": "The export service is not ready yet; refresh and try again.",
			"export.title": "Export session",
			"export.loading": "Reading the conversation…",
			"export.selected": "{selected} of {total} messages selected",
			"export.rangeAll": "All",
			"export.range10": "Last 10",
			"export.range30": "Last 30",
			"export.range50": "Last 50",
			"export.rangeNone": "None",
			"export.destination": "Save to",
			"export.destinationDefault": "Downloads folder",
			"export.chooseFolder": "Choose folder…",
			"export.pickerUnavailable": "This environment has no folder picker; the file goes to the Downloads folder.",
			"export.format": "Format",
			"export.actionCopy": "Copy",
			"export.actionSave": "Export",
			"export.actionPrint": "Print",
			"export.noneSelected": "Select at least one message",
			"export.avatarUser": "Me",
			"export.avatarAssistant": "AI",
			"export.copyLabel": "Copy",
			"export.copiedLabel": "Copied",
			"export.metaSession": "Session",
			"export.metaCwd": "Working directory",
			"export.metaExported": "Exported",
			"export.metaMessages": "Messages",
			"export.roleUser": "User",
			"export.roleAssistant": "Assistant",
			"menu.exportPanel": "Select messages in the conversation…",
			"select.mode": "Selection mode",
			"select.count": "{n} / {total} selected",
			"select.all": "Select all",
			"select.allHint": "Covers the messages already loaded",
			"select.none": "Select none",
			"select.through": "Select to here",
			"select.throughHint": "Select every message from the top down to the current scroll position",
			"select.export": "Export {n}",
			"select.cancel": "Exit selection",
			"select.toggle": "Select this message",
			"select.nothing": "Tick the messages to export first",
			"select.unresolved": "The ticked messages did not line up with the session log; leave selection mode and try again",
			"select.notOpen": "Open this session first, then enter selection mode",
			"host.sessionIdRequired": "No session id was given.",
			"host.sessionIdsRequired": "No session list was given.",
			"host.pathUnverified": "The host could not resolve that directory.",
			"host.applicationRequired": "No application was specified.",
			"host.batchFailed": "No sessions could be deleted.",
			"host.removeFailed": "Could not delete: the log directory is still on disk.",
			"host.exportNameInvalid": "That file name cannot be used.",
			"host.exportPathInvalid": "That folder cannot be used.",
			"host.exportWriteFailed": "The export directory could not be written.",
			"host.revealFailed": "Could not select it in the file manager.",
			"app.finder": "Finder",
			"app.terminal": "Terminal",
			"app.explorer": "File Explorer",
			"app.windowsTerminal": "Windows Terminal",
			"app.commandPrompt": "Command Prompt",
			"app.powershell": "Windows PowerShell",
			"settings.title": "Session menu",
			"settings.markUnread.label": "Mark as unread",
			"settings.markUnread.hint": "Adds a blue dot until you reopen the session",
			"settings.copy.label": "Copy",
			"settings.copy.hint": "Copies the session ID or working directory",
			"settings.export.label": "Export session",
			"settings.export.hint": "Tick the messages in a preview, pick a folder, then save Markdown or HTML or print to PDF",
			"settings.reveal.label": "Show in file manager",
			"settings.reveal.hint": "Reveals the session folder in your file manager",
			"settings.openWith.label": "Open with",
			"settings.openWith.hint": "Opens the session folder in your editor or terminal",
			"settings.delete.label": "Delete session",
			"settings.delete.hint": "Removes the log from disk, child sessions too",
			"settings.deleteArchived.label": "Delete all archived sessions",
			"settings.deleteArchived.hint": "Clears the logs of every archived session at once",
			"settings.statusDots.label": "Status dots",
			"settings.statusDots.hint": "Dots for unread and failed sessions",
			"settings.hoverInfo.label": "Hover card",
			"settings.hoverInfo.hint": "Shows the working directory and last error on hover",
			"settings.expand": "Expand",
			"settings.collapse": "Collapse",
			"settings.childLocked": "Unavailable while {name} is off",
			"settings.appsUnavailable": "No applications found",
			"close": "Close"
		};

		/** Class of this plugin's own settings-nav glyph; the section contributes it through `settings.section.icon`. */
		const SETTINGS_NAV_GLYPH_CLASS = "dsm-settings-nav-glyph";

		/** The plugin icon (icon.svg: three session rows plus the trailing dots) as a single-colour CSS mask — only the alpha channel is used, the colour comes from currentColor. */
		const SETTINGS_NAV_ICON = "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20x='3.5'%20y='6.8'%20width='17'%20height='2.8'%20rx='1.4'%20fill='%23000'/%3E%3Crect%20x='3.5'%20y='14.6'%20width='17'%20height='2.8'%20rx='1.4'%20fill='%23000'/%3E%3Crect%20x='3.5'%20y='22.4'%20width='10.5'%20height='2.8'%20rx='1.4'%20fill='%23000'/%3E%3Ccircle%20cx='26'%20cy='8.2'%20r='1.9'%20fill='%23000'/%3E%3Ccircle%20cx='26'%20cy='16'%20r='1.9'%20fill='%23000'/%3E%3Ccircle%20cx='26'%20cy='23.8'%20r='1.9'%20fill='%23000'/%3E%3C/svg%3E\")";

		/** Shelf caret mask (a filled right triangle; CSS rotates it for the open state). */
		const SHELF_CARET_ICON = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='currentColor'><path d='M5.9 2.9a.6.6 0 0 0-.95.48v9.24a.6.6 0 0 0 .95.48l6.4-4.62a.6.6 0 0 0 0-.96L5.9 2.9Z'/></svg>")}")`;

		/** Shelf folder mask. */
		const SHELF_FOLDER_ICON = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='currentColor'><path d='M2 4.3c0-.72.58-1.3 1.3-1.3h2.4c.38 0 .74.17.99.46l.72.86h5.29c.72 0 1.3.58 1.3 1.3v6.2c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V4.3Z'/></svg>")}")`;

		/** Shelf pin mask. */
		const SHELF_MORE_ICON = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='3' cy='8' r='1.4'/><circle cx='8' cy='8' r='1.4'/><circle cx='13' cy='8' r='1.4'/></svg>")}")`;
		const SHELF_UNPIN_ICON = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='black' stroke-width='1.4' stroke-linecap='round'><path d='M6 2h4M7 2v4L4 9v1h8v-1l-3-3V2M8 10v4'/><path d='M2 14L14 2'/></svg>")}")`;

		/** Plugin styles injected once; class names all use the dsm- prefix to avoid clashing with other plugins. */
		const STYLE = [
			'.dsm-icon-button{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:0;border-radius:4px;background:none;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
			'.dsm-icon-button:hover{color:var(--dsw-alias-label-primary)}',
			'.dsm-icon-button[data-tone="danger"]:hover{color:var(--dsw-alias-state-error-primary)}',
			'.dsm-header-button{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer}',
			'.dsm-header-button:hover{background:var(--dsw-alias-interactive-bg-hover)}',
			'.dsm-header-button[data-tone="danger"]:hover{color:var(--dsw-alias-state-error-primary)}',
			'.dsm-dot{position:relative;display:inline-block;flex:none;width:10px;height:10px;color:var(--dsw-alias-state-business-primary)}',
			'.dsm-dot::after{position:absolute;inset:20%;border-radius:50%;background:currentColor;content:""}',
			'.dsm-dot[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}',
			'.dsm-danger-label{color:var(--dsw-alias-state-error-primary)}',
			'.dsm-error-text{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}',
			'.dsm-status-text{color:var(--dsw-alias-label-secondary)}',
			// Native MenuItemButton has no submenu support, so the trigger row is drawn to the official .item dimensions.
			'.dsm-menu-row{display:flex;align-items:center;gap:6px;width:100%;min-height:34px;padding:6px 8px;border:0;border-radius:var(--dsw-radius-md);background:none;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;text-align:left;cursor:pointer}',
			'.dsm-menu-row:hover:not(:disabled),.dsm-menu-row:focus-visible:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);outline:none}',
			'.dsm-menu-row:disabled{opacity:.4;cursor:not-allowed}',
			'.dsm-menu-icon{display:inline-flex;flex:none;align-items:center;justify-content:center;width:14px;height:14px;color:var(--dsw-alias-menu-icon)}',
			'.dsm-menu-icon svg{width:14px;height:14px}',
			'.dsm-menu-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.dsm-menu-chevron{display:inline-flex;flex:none;color:var(--dsw-alias-label-caption)}',
			// The submenu panel is mounted with fixed positioning: there is no new fixed containing block inside the menu, so .viewport does not clip it.
			'.dsm-submenu{position:fixed;z-index:1101;min-width:163px;padding:4px}',
			'.dsm-submenu-bridge{position:fixed;z-index:1100}',
			'.dsm-project-backdrop{position:fixed;inset:0;z-index:1102;background:transparent}',
			'.dsm-project-menu{position:fixed;z-index:1103;min-width:196px;max-width:min(320px,calc(100vw - 16px));padding:4px}',
			// Unchecked rows keep the icon column so both labels stay aligned under the check mark.
			'.dsm-project-menu-blank{display:inline-block;flex:none;width:16px;height:16px}',
			'.dsm-project-pin{display:inline-block;flex:none;width:12px;height:12px;margin:0 4px 0 0;vertical-align:-1px;background:var(--dsw-alias-state-business-primary);-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cpath d=%27M9.6 1.2 14.8 6.4a.9.9 0 0 1-.5 1.5l-1.9.3-2.7 2.7.2 1.6a.6.6 0 0 1-1 .5L5.6 9.7l-2.6 2.6a.7.7 0 1 1-1-1l2.6-2.6L1.3 5.4a.6.6 0 0 1 .5-1l1.6.2 2.7-2.7.3-1.9a.9.9 0 0 1 1.5-.5z%27/%3E%3C/svg%3E");-webkit-mask-size:12px 12px;-webkit-mask-position:center;-webkit-mask-repeat:no-repeat;mask-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cpath d=%27M9.6 1.2 14.8 6.4a.9.9 0 0 1-.5 1.5l-1.9.3-2.7 2.7.2 1.6a.6.6 0 0 1-1 .5L5.6 9.7l-2.6 2.6a.7.7 0 1 1-1-1l2.6-2.6L1.3 5.4a.6.6 0 0 1 .5-1l1.6.2 2.7-2.7.3-1.9a.9.9 0 0 1 1.5-.5z%27/%3E%3C/svg%3E");mask-size:12px 12px;mask-position:center;mask-repeat:no-repeat}',
			'[data-session-menu-project-menu="true"]{background:var(--dsw-alias-interactive-bg-hover);border-radius:var(--dsw-radius-md)}',
			'[data-session-menu-project-menu="true"] [class*="rowActions"]{opacity:1}',
			'.dsm-project-modal.dsm-project-modal{width:min(560px,100%)}',
			'.dsm-project-field{display:flex;flex-direction:column;gap:6px;margin:0 0 16px}',
			'.dsm-project-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
			'.dsm-project-input{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}',
			'.dsm-project-input:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}',
			'.dsm-project-folder-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);overflow:hidden}',
			'.dsm-project-folder{display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 10px;border-top:.5px solid var(--dsw-alias-border-l2)}',
			'.dsm-project-folder:first-child{border-top:0}',
			'.dsm-project-folder-icon{display:inline-flex;flex:none;color:var(--dsw-alias-menu-icon)}',
			'.dsm-project-folder-text{display:flex;flex-direction:column;flex:1;min-width:0;gap:1px}',
			'.dsm-project-folder-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:18px}',
			'.dsm-project-folder-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
			'.dsm-project-folder-actions{display:flex;align-items:center;gap:6px;flex:none}',
			'.dsm-project-badge{flex:none;padding:1px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
			'.dsm-project-link{padding:2px;border:0;background:none;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
			'.dsm-project-link:disabled{opacity:.5;cursor:default}',
			'.dsm-project-confirm-text{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
			'.dsm-project-add{display:flex;align-items:center;gap:6px;width:100%;padding:8px 10px;border:0;background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer}',
			'.dsm-project-add:hover:not(:disabled){color:var(--dsw-alias-label-primary)}',
			'.dsm-project-hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
			'.dsm-relink-button{-webkit-mask:url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%3E%3Cpath%20fill=%27black%27%20d=%27M10%2013a5%205%200%200%200%207.07%200l3-3a5%205%200%200%200-7.07-7.07l-1.72%201.71a1%201%200%200%200%201.41%201.42l1.72-1.71a3%203%200%200%201%204.24%204.24l-3%203a3%203%200%200%201-4.24%200%201%201%200%200%200-1.41%201.41zm4-2a5%205%200%200%200-7.07%200l-3%203a5%205%200%200%200%207.07%207.07l1.71-1.71a1%201%200%200%200-1.41-1.42l-1.71%201.71a3%203%200%200%201-4.24-4.24l3-3a3%203%200%200%201%204.24%200%201%201%200%200%200%201.41-1.41z%27/%3E%3C/svg%3E") center/14px 14px no-repeat;mask:url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%3E%3Cpath%20fill=%27black%27%20d=%27M10%2013a5%205%200%200%200%207.07%200l3-3a5%205%200%200%200-7.07-7.07l-1.72%201.71a1%201%200%200%200%201.41%201.42l1.72-1.71a3%203%200%200%201%204.24%204.24l-3%203a3%203%200%200%201-4.24%200%201%201%200%200%200-1.41%201.41zm4-2a5%205%200%200%200-7.07%200l-3%203a5%205%200%200%200%207.07%207.07l1.71-1.71a1%201%200%200%200-1.41-1.42l-1.71%201.71a3%203%200%200%201-4.24-4.24l3-3a3%203%200%200%201%204.24%200%201%201%200%200%200%201.41-1.41z%27/%3E%3C/svg%3E") center/14px 14px no-repeat;color:var(--dsw-alias-menu-icon)}',
			'.dsm-relink-button:hover{color:var(--dsw-alias-label-primary)}',
			'.dsm-relink-modal.dsm-relink-modal{width:min(560px,100%)}',
			'.dsm-relink-list{display:flex;flex-direction:column;max-height:220px;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md)}',
			'.dsm-relink-row{display:flex;flex-direction:column;gap:1px;padding:6px 10px;border-top:.5px solid var(--dsw-alias-border-l2)}',
			'.dsm-relink-row:first-child{border-top:0}',
			'.dsm-relink-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary)}',
			'.dsm-relink-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
			'.dsm-relink-empty{padding:10px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
			'.dsm-shelf{display:flex;flex-direction:column;gap:1px;padding:0 0 2px 4px}',
			'.dsm-shelf-head{display:flex;align-items:center;gap:6px;min-height:28px;padding:2px 8px 0;color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:20px}',
			'.dsm-shelf-fold{display:inline-flex;align-items:center;gap:4px;min-width:0;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:14px;line-height:20px;text-align:left;cursor:pointer}',
			// The caret and the ⋯ only appear while the header is hovered or focused, the way the sidebar treats its own section rows.
			'.dsm-shelf-grouphead{display:flex;align-items:center;min-height:26px;padding:2px 8px 0;color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:20px}',
			'.dsm-shelf-groupfold{display:inline-flex;flex:none;align-items:center;gap:4px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left}',
			'button.dsm-shelf-groupfold{cursor:pointer}',
			'.dsm-shelf-groupfold svg{flex:none;transition:transform .15s var(--ds-ease-in-out)}',
			'.dsm-shelf-grouplabel{flex:none;white-space:nowrap}',
			`.dsm-shelf-chevron{display:inline-block;flex:none;width:12px;height:12px;background:currentColor;-webkit-mask:${SHELF_CARET_ICON} center/contain no-repeat;mask:${SHELF_CARET_ICON} center/contain no-repeat;transition:transform .15s var(--ds-ease-in-out)}`,
			'.dsm-shelf-chevron[data-open="true"]{transform:rotate(90deg)}',
			'.dsm-shelf-title{flex:none;min-width:0}',
			// The section chevron only shows while the header is hovered, like the reference grouping header.
			'.dsm-shelf-head .dsm-shelf-chevron{width:6px;height:6px;background:none;-webkit-mask:none;mask:none;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);opacity:0;transition:opacity .12s var(--ds-ease-in-out),transform .15s var(--ds-ease-in-out)}',
			'.dsm-shelf-head .dsm-shelf-chevron[data-open="true"]{transform:rotate(45deg)}',
			'.dsm-shelf-head:hover .dsm-shelf-chevron,.dsm-shelf-head:focus-within .dsm-shelf-chevron{opacity:1}',
			'.dsm-shelf-section-fold{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:18px;padding:0;border:0;background:none;color:var(--dsw-alias-label-caption);cursor:pointer;opacity:0;transition:opacity .12s var(--ds-ease-in-out)}',
			'.dsm-shelf-section-fold:focus-visible,[class*="sectionHeader"]:hover .dsm-shelf-section-fold,[class*="sectionHeader"]:focus-within .dsm-shelf-section-fold{opacity:1}',
			'.dsm-shelf-section-chevron{display:block;flex:none;width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);transition:transform .15s var(--ds-ease-in-out)}',
			'.dsm-shelf-section-chevron[data-open="true"]{transform:rotate(45deg)}',
			'.dsm-shelf-group{display:flex;flex-direction:column;gap:1px}',

			'.dsm-shelf-row{display:flex;align-items:center;gap:2px;border-radius:var(--dsw-radius-md)}',
			'.dsm-shelf-row:hover{background:var(--dsw-alias-interactive-bg-hover)}',
			'.dsm-shelf-main{display:flex;align-items:center;gap:6px;flex:1;min-width:0;min-height:34px;padding:0 8px;border:0;border-radius:inherit;background:none;color:inherit;font:inherit;font-size:14px;line-height:20px;text-align:left;cursor:pointer}',
			'.dsm-shelf-action{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;margin-right:4px;padding:0;border:0;border-radius:6px;background:none;color:var(--dsw-alias-label-tertiary);cursor:pointer;opacity:0;transition:opacity .12s var(--ds-ease-in-out)}',
			'.dsm-shelf-row:hover .dsm-shelf-action,.dsm-shelf-row:focus-within .dsm-shelf-action,.dsm-shelf-action:focus-visible{opacity:1}',
			'.dsm-shelf-action:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
			`.dsm-shelf-more{width:14px;height:14px;background:currentColor;-webkit-mask:${SHELF_MORE_ICON} center/contain no-repeat;mask:${SHELF_MORE_ICON} center/contain no-repeat}`,
			`.dsm-shelf-unpin{width:14px;height:14px;background:currentColor;-webkit-mask:${SHELF_UNPIN_ICON} center/contain no-repeat;mask:${SHELF_UNPIN_ICON} center/contain no-repeat}`,
			'.dsm-shelf-slot{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:20px;color:var(--dsw-alias-label-tertiary)}',
			`.dsm-shelf-folder{width:16px;height:16px;background:currentColor;-webkit-mask:${SHELF_FOLDER_ICON} center/contain no-repeat;mask:${SHELF_FOLDER_ICON} center/contain no-repeat}`,
			'.dsm-shelf-project[data-open="true"] .dsm-shelf-folder{color:var(--dsw-alias-state-business-primary)}',
			'.dsm-shelf-project .dsm-shelf-chevron{display:none;color:var(--dsw-alias-label-caption)}',
			'.dsm-shelf-project:hover .dsm-shelf-chevron,.dsm-shelf-project:focus-within .dsm-shelf-chevron{display:inline-flex}',
			'.dsm-shelf-project:hover .dsm-shelf-folder,.dsm-shelf-project:focus-within .dsm-shelf-folder{display:none}',
			'.dsm-shelf-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.dsm-shelf-status{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:20px}',
			'.dsm-shelf-dot{position:relative;display:inline-block;flex:none;width:10px;height:10px}',
			'.dsm-shelf-dot::after{content:"";position:absolute;inset:20%;border-radius:50%;background:currentColor}',
			'.dsm-shelf-dot[data-state="idle"]{color:var(--dsw-alias-state-idle-primary)}',
			'.dsm-shelf-dot[data-state="done"]{color:var(--dsw-alias-state-success-primary)}',
			'.dsm-shelf-dot[data-state="warning"]{color:var(--dsw-alias-state-warn-primary)}',
			'.dsm-shelf-dot[data-state="error"]{color:var(--dsw-alias-state-error-primary)}',
			'.dsm-shelf-dot[data-tone="unread"]{color:var(--dsw-alias-state-business-primary)}',
			'.dsm-shelf-spinner{flex:none;color:var(--dsw-alias-label-tertiary)}',
			'.dsm-shelf-spinner-motion{transform-origin:center;animation:dsm-shelf-spin 1.5s linear infinite}',
			'.dsm-shelf-spinner-track,.dsm-shelf-spinner-arc{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}',
			'.dsm-shelf-spinner-track{opacity:.25}',
			'.dsm-shelf-spinner-arc{stroke-dasharray:12 150;animation:dsm-shelf-dash 1.5s ease-in-out infinite}',
			'@keyframes dsm-shelf-spin{to{transform:rotate(360deg)}}',
			'@keyframes dsm-shelf-dash{0%{stroke-dasharray:12 150;stroke-dashoffset:0}50%{stroke-dasharray:24 150;stroke-dashoffset:-6}to{stroke-dasharray:12 150;stroke-dashoffset:0}}',
			'@media (prefers-reduced-motion:reduce){.dsm-shelf-spinner-motion,.dsm-shelf-spinner-arc{animation:none}.dsm-shelf-spinner-arc{stroke-dasharray:18 150;stroke-dashoffset:-3}}',
			'.dsm-shelf-session .dsm-shelf-main{min-height:32px;padding-left:20px;gap:6px}',
			'.dsm-shelf-session.dsm-shelf-loose .dsm-shelf-main{padding-left:8px}',
			'.dsm-shelf-session-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.dsm-hover-lines{display:flex;flex-direction:column;gap:8px}',
			'.dsm-hover-path{overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;white-space:nowrap}',
			'.dsm-hover-status{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:20px}',
			'.dsm-hover-status svg{flex:none;margin:0 -4px}',
			'.dsm-hover-copy{margin-left:auto;color:inherit;opacity:.7}',
			'.dsm-hover-copy:hover{opacity:1}',
			// Settings section: the rows reuse the official label palette, and only the first row skips its top border.
			'.dsm-settings{box-sizing:border-box;display:flex;flex-direction:column;width:100%;max-width:820px;min-width:0;margin:0 auto;padding:2px 0 36px;color:var(--dsw-alias-label-primary)}',
			'.dsm-settings-title{margin:0;font-size:16px;line-height:24px;font-weight:650}',
			'.dsm-settings-list{margin-top:10px;display:flex;flex-direction:column}',
			'.dsm-settings-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:14px 0;border-top:.5px solid var(--dsw-alias-border-l2)}',
			'.dsm-settings-row:first-child{border-top:0}',
			'.dsm-settings-copy{display:flex;flex-direction:column;gap:4px;min-width:0}',
			'.dsm-settings-label{font-size:14px;line-height:20px}',
			'.dsm-settings-hint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
			// Expandable group: the triangle sits left of the title on the same line, and the second-level switches start under the title.
			// The 24x24 button is the hit area; the negative margins keep it from growing the row (the line box stays as tall as the label).
			// Colour and hover follow the sidebar's own arrow (--dsw-alias-label-caption at rest, primary on hover).
			'.dsm-settings-label-row{display:flex;align-items:center;gap:4px;min-width:0}',
			'.dsm-settings-expander{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;margin:-2px 0 -2px -4px;padding:0;border:0;border-radius:4px;background:none;color:var(--dsw-alias-label-caption);cursor:pointer}',
			'.dsm-settings-expander:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
			// The arrow is the official IconTriangleRightFillRegular drawn at its own 14px default: same icon, size and colour as the
			// workspace row in the sidebar, instead of a full-bleed solid block. Unfolded it turns 90° into the pointing-down shape.
			'.dsm-settings-triangle{transition:transform .15s var(--ds-ease-in-out)}',
			'.dsm-settings-expander[data-expanded="true"] .dsm-settings-triangle{transform:rotate(90deg)}',
			'@media (prefers-reduced-motion:reduce){.dsm-settings-triangle{transition:none}}',
			// Second-level block: a 1px guide runs down the group's left edge and the block is inset, so the children read as members of
			// the row above rather than as more top-level rows.
			'.dsm-settings-children{display:flex;flex-direction:column;gap:2px;margin-left:12px;padding:0 0 12px 18px;border-left:1px solid var(--dsw-alias-border-l2)}',
			// The trailing right padding pulls the child switches inwards, so a second-level switch never lines up with a first-level one.
			'.dsm-settings-child{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:6px 14px 6px 0}',
			'.dsm-settings-child .dsm-switch-child{transform:scale(.85);transform-origin:100% 50%}',
			'.dsm-settings-child-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px}',
			// The stored choice of a locked child stays visible: dimmed, not hidden, so "off parent, child still remembered" reads as intentional.
			'.dsm-settings-child[data-locked="true"] .dsm-settings-child-label{opacity:.5}',
			'.dsm-settings-empty{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
			// The official separatorBefore is only a 0.5px translucent hairline, nearly invisible on frosted glass, so a 1px line of the same color is drawn here.
			'.dsm-sep{height:1px;margin:3px 2px;background:var(--dsw-alias-border-l2)}',
			'.dsm-app-icon{width:14px;height:14px;border-radius:3px;display:block}',
			// Export dialog: the conversation is the body, one tickable row per message, above the folder and format lines.
			// The platform dialog is 380px wide and exposes no width prop, so the class it does take is used to widen it;
			// the doubled selector outranks the dialog's own single-class rule whichever stylesheet lands last.
			'.dsm-export-modal.dsm-export-modal{width:min(920px,100%);max-height:100%}',
			'.dsm-export-content.dsm-export-content{min-height:0;overflow-y:auto;overscroll-behavior:contain}',
			'.dsm-export-range-row{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}',
			'.dsm-export-range{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:inherit;font:inherit;font-size:12px;line-height:20px;padding:2px 8px;border-radius:6px;cursor:pointer}',
			'.dsm-export-range:hover:not(:disabled){border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}',
			'.dsm-export-range:disabled{opacity:.5;cursor:default}',
			'.dsm-export-list{max-height:52vh;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);padding:6px;display:flex;flex-direction:column;gap:6px}',
			'.dsm-export-row{display:flex;gap:8px;align-items:flex-start;padding:6px 8px;border-radius:8px;cursor:pointer}',
			'.dsm-export-row:hover{background:var(--dsw-alias-bg-l2,transparent)}',
			'.dsm-export-row-off{opacity:.45}',
			'.dsm-export-check{margin:2px 0 0;flex:none;accent-color:var(--dsw-alias-state-business-primary)}',
			'.dsm-export-col{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
			'.dsm-export-meta{display:flex;gap:8px;font-size:11px;color:var(--dsw-alias-label-tertiary)}',
			'.dsm-export-role{font-weight:600;color:var(--dsw-alias-label-secondary)}',
			'.dsm-export-text{font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);white-space:pre-wrap;word-break:break-word;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}',
			'.dsm-export-line{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:10px 0 0;font-size:12px}',
			'.dsm-export-line-label{flex:none;color:var(--dsw-alias-label-secondary)}',
			'.dsm-export-path{flex:1;min-width:0;color:var(--dsw-alias-label-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
			'.dsm-export-format{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:inherit;font:inherit;font-size:12px;line-height:20px;padding:2px 8px;border-radius:6px;cursor:pointer}',
			'.dsm-export-format-on{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary);font-weight:600}',
			// Message selection mode: the checkbox lives inside the row it belongs to (see the "Message selection" region), and the
			// gutter is padding instead of a negative offset so the transcript's own overflow cannot clip it. The attribute is
			// spelled out here because the constants that name it are declared further down, after this stylesheet is built.
			'[data-session-menu-selectable]{position:relative;padding-left:26px}',
			'.dsm-row-check{position:absolute;left:4px;top:10px;width:15px;height:15px;margin:0;padding:0;cursor:pointer;accent-color:var(--dsw-alias-state-business-primary)}',
			'.dsm-row-check:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}',
			'.dsm-selection-bar{position:fixed;z-index:1102;left:50%;bottom:calc(var(--dsh-composer-height,152px) + 16px);transform:translateX(-50%);display:flex;align-items:center;flex-wrap:wrap;gap:8px;max-width:min(780px,calc(100vw - 48px));padding:8px 10px;border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);box-shadow:var(--dsw-elevation-panel);color:var(--dsw-alias-label-primary)}',
			'.dsm-selection-count{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;white-space:nowrap}',
			'.dsm-selection-primary{color:var(--dsw-alias-state-business-primary);font-weight:600;white-space:nowrap}',
			'.dsm-selection-rule{flex:none;width:1px;height:18px;background:var(--dsw-alias-border-l2)}',
			'.dsm-selection-error{flex-basis:100%;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
			// The settings nav renders this plugin's own glyph through the `settings.section.icon` slot (see SettingsNavIcon); the mask keeps it a currentColor shape so hover and selection tint it like the shipped icons.
			`.${SETTINGS_NAV_GLYPH_CLASS}{display:block;flex:none;background:currentColor;-webkit-mask:${SETTINGS_NAV_ICON} center/contain no-repeat;mask:${SETTINGS_NAV_ICON} center/contain no-repeat}`
		].join("\n");

		// #region Unread mark storage
		/**
		 * Unread marks live only in the browser: the host has no notion of "unread", and the official completionUnread
		 * is just an in-process Set (lost on refresh); the price is no cross-device sync (see DESIGN.md limitation 4).
		 */
		const STORAGE_KEY = "dsh.session-menu.unread.v1";

		/** The current set of unread session ids; every change replaces it wholesale so useSyncExternalStore gets a new snapshot. */
		let unreadIds = readStoredUnread();

		/** Subscribers of the unread set. */
		const unreadListeners = new Set();

		function readStoredUnread() {
			try {
				const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
				if (raw === null || raw === void 0) return new Set();
				const parsed = JSON.parse(raw);
				const ids = parsed !== null && typeof parsed === "object" && Array.isArray(parsed.ids) ? parsed.ids : [];
				return new Set(ids.filter((id) => typeof id === "string" && id !== ""));
			} catch (_error) {
				return new Set();
			}
		}

		function writeStoredUnread() {
			try {
				globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({
					version: 1,
					ids: [...unreadIds]
				}));
			} catch (_error) {
				/* When the write fails in private mode it still works for this session and is only lost after a refresh. */
			}
		}

		function publishUnread() {
			for (const listener of [...unreadListeners]) listener();
		}

		function subscribeUnread(listener) {
			unreadListeners.add(listener);
			return () => {
				unreadListeners.delete(listener);
			};
		}

		/** React subscription hook that reads the unread set. */
		function useUnreadIds() {
			return React.useSyncExternalStore(subscribeUnread, () => unreadIds, () => unreadIds);
		}

		/**
		 * Main view (currently open session) id: the row in the list snapshot with `retainedBy.mainView > 0`, the same
		 * criterion ui-workspace uses to decide the current session.
		 *
		 * @param snapshot - the session list snapshot.
		 * @returns the main view session id, or undefined.
		 */
		function mainSessionId(snapshot) {
			const byId = snapshot?.byId;
			if (byId === void 0 || byId === null) return void 0;
			for (const row of Object.values(byId)) {
				if (row !== null && typeof row === "object" && (row.retainedBy?.mainView ?? 0) > 0) return row.id;
			}
			return void 0;
		}

		/**
		 * Guard for the case where the session being marked is the one in the main view: without it, the automatic
		 * clear right afterwards would wipe the mark immediately (looking like nothing happened), so automatic
		 * clearing is only allowed once the main view has left this session and come back.
		 */
		let openGuard;

		/** Write an unread mark; nothing is persisted and nobody is notified when the value does not change. */
		function setMarked(sessionId, marked) {
			const has = unreadIds.has(sessionId);
			if (marked === has) return;
			const next = new Set(unreadIds);
			if (marked) next.add(sessionId);
			else next.delete(sessionId);
			unreadIds = next;
			writeStoredUnread();
			publishUnread();
		}

		/** Menu action: mark as unread (with the "currently viewing" guard). */
		function markUnread(sessionId) {
			openGuard = currentMainSessionId() === sessionId ? { sessionId, leftMain: false } : void 0;
			setMarked(sessionId, true);
		}

		/** Menu action: mark as read. */
		function markRead(sessionId) {
			if (openGuard !== void 0 && openGuard.sessionId === sessionId) openGuard = void 0;
			setMarked(sessionId, false);
		}
		// #endregion

		// #region Item switches
		/**
		 * Which menu entries and row decorations this plugin renders at all. Like the unread marks these live only in
		 * the browser; one switch per feature, and a feature that is off renders nothing — no disabled placeholder and
		 * no orphan separator left behind.
		 */
		const ITEMS_KEY = "dsh.session-menu.items.v1";

		/** Every switch key, in the order the settings page lists them. */
		const ITEM_KEYS = ["markUnread", "copy", "export", "reveal", "openWith", "delete", "deleteArchived", "statusDots", "hoverInfo", "projectMenu"];

		/**
		 * Read the stored switches: every switch defaults to on, so an untouched install behaves exactly as before.
		 * Only a stored boolean counts — a missing, unknown or damaged value keeps the default, because one bad entry
		 * must never take the whole menu down.
		 *
		 * @returns the switch map (all keys present).
		 */
		function readStoredItems() {
			const items = {};
			for (const key of ITEM_KEYS) items[key] = true;
			try {
				const raw = globalThis.localStorage?.getItem(ITEMS_KEY);
				if (raw === null || raw === void 0) return items;
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object") return items;
				for (const key of ITEM_KEYS) {
					if (typeof parsed[key] === "boolean") items[key] = parsed[key];
				}
			} catch (_error) {
				/* Unreadable storage (damaged JSON, private mode) keeps every default. */
			}
			return items;
		}

		/** The current switches; every change replaces the object wholesale so subscribers see a new snapshot. */
		let itemSettings = readStoredItems();

		/** Subscribers of the switch map. */
		const itemListeners = new Set();

		function readItems() {
			return itemSettings;
		}

		function writeStoredItems() {
			try {
				globalThis.localStorage?.setItem(ITEMS_KEY, JSON.stringify(itemSettings));
			} catch (_error) {
				/* When the write fails the switch still applies to this session and is only lost after a refresh. */
			}
		}

		function publishItems() {
			for (const listener of [...itemListeners]) listener();
		}

		function subscribeItems(listener) {
			itemListeners.add(listener);
			return () => {
				itemListeners.delete(listener);
			};
		}

		/** Settings page action: flip one switch, persist it, and let every reader re-render at once. */
		function setItem(key, enabled) {
			if (itemSettings[key] === enabled) return;
			itemSettings = { ...itemSettings, [key]: enabled };
			writeStoredItems();
			publishItems();
		}

		/** React subscription hook: the settings page writes and every seat reads through it. */
		function useItems() {
			const [items, setItems] = React.useState(readItems);
			React.useEffect(() => {
				const sync = () => setItems(readItems());
				/* Resync once on mount: the store may have changed between render and effect. */
				sync();
				return subscribeItems(sync);
			}, []);
			return items;
		}

		/**
		 * Second-level switches of the two expandable groups (`copy` / `openWith`).
		 *
		 * They live under a **separate key** on purpose: `dsh.session-menu.items.v1` is already on users' machines
		 * and an older build of this plugin rewrites that key from its own eight-entry map, so anything stored
		 * inside it would be dropped the next time an old build flips a switch. A key the old build never touches
		 * cannot lose data.
		 */
		const CHILDREN_KEY = "dsh.session-menu.itemChildren.v1";

		/** The groups that own second-level switches, in settings order; every other row is a plain on/off switch. */
		const CHILD_GROUPS = ["copy", "openWith"];

		/**
		 * Menu item key → stored child key of the copy group. The submenu entry keys are short (`id` / `cwd`) while
		 * the stored keys spell out what they copy.
		 */
		const COPY_CHILD_KEYS = { id: "sessionId", cwd: "cwd" };

		/**
		 * Read the stored child switches: `{ copy: { sessionId: false }, openWith: { "/Applications/Xcode.app": false } }`.
		 *
		 * Only stored booleans count and only the groups above are read; an absent entry means on, so an application
		 * the host reports for the first time (or a group nobody has opened yet) is enabled by default. Damaged
		 * storage keeps every default, exactly like the flat map above.
		 *
		 * @returns the child switch map (`{ [group]: { [key]: boolean } }`).
		 */
		function readStoredChildItems() {
			const groups = {};
			for (const group of CHILD_GROUPS) groups[group] = {};
			try {
				const raw = globalThis.localStorage?.getItem(CHILDREN_KEY);
				if (raw === null || raw === void 0) return groups;
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object") return groups;
				for (const group of CHILD_GROUPS) {
					const stored = parsed[group];
					if (stored === null || typeof stored !== "object" || Array.isArray(stored)) continue;
					for (const key of Object.keys(stored)) {
						if (typeof stored[key] === "boolean") groups[group][key] = stored[key];
					}
				}
			} catch (_error) {
				/* Unreadable storage (damaged JSON, private mode) keeps every default. */
			}
			return groups;
		}

		/** The current child switches; every change replaces the object wholesale so subscribers see a new snapshot. */
		let childItems = readStoredChildItems();

		/** Subscribers of the child switch map. */
		const childListeners = new Set();

		function readChildItems() {
			return childItems;
		}

		function writeStoredChildItems() {
			try {
				globalThis.localStorage?.setItem(CHILDREN_KEY, JSON.stringify(childItems));
			} catch (_error) {
				/* When the write fails the switch still applies to this session and is only lost after a refresh. */
			}
		}

		function publishChildItems() {
			for (const listener of [...childListeners]) listener();
		}

		function subscribeChildItems(listener) {
			childListeners.add(listener);
			return () => {
				childListeners.delete(listener);
			};
		}

		/**
		 * Settings page action: flip one child switch. The value is stored even while the group's own switch is off,
		 * so turning the group back on restores exactly what the user had picked.
		 */
		function setChildItem(group, key, enabled) {
			const current = childItems[group] ?? {};
			if (current[key] === enabled) return;
			childItems = { ...childItems, [group]: { ...current, [key]: enabled } };
			writeStoredChildItems();
			publishChildItems();
		}

		/**
		 * Whether one child entry is on in a given snapshot: only a stored value decides, so an entry nobody has ever
		 * touched (a newly installed application, a system handler listed per directory) keeps its default.
		 *
		 * @param items - a child switch snapshot from `useChildItems()`.
		 * @param group - `copy` / `openWith`.
		 * @param key - child key (`sessionId` / `cwd` / an application id).
		 * @param defaultOn - value for an entry the user never touched.
		 * @returns whether the entry may render.
		 */
		function childItemOn(items, group, key, defaultOn = true) {
			const stored = items[group]?.[key];
			if (stored === true || stored === false) return stored;
			return defaultOn;
		}

		/** Slot holding one row per "..." menu entry; the kernel registers its own rows here too. */
		const MENU_ITEM_SLOT = "sidebar.workspaces.session.menu.item";

		/** Id the kernel registers its own "copy Session ID" row under (`dsh-client-ui-workspace`). */
		const NATIVE_SESSION_ID = "session-id";

		/**
		 * Registration id of a stored slot entry.
		 *
		 * The renderer reads ids as `entry.options.id` (`dsh-client-ui-renderer/lib/client.js`, the keyed-slot path:
		 * `entriesOfSlot(slotKey).find((e) => e.options.key === ...)` and `id: entry.options.id`), so that field is
		 * asked first; the other shapes are only there to survive a build that flattens the entry.
		 *
		 * @param entry - one entry from `entriesOfSlot()`.
		 * @returns the id, or an empty string when this entry does not carry one.
		 */
		function entryId(entry) {
			const candidate = entry?.options?.id ?? entry?.id ?? entry?.entry?.id;
			return typeof candidate === "string" ? candidate : "";
		}

		/**
		 * Whether the kernel already puts its own "copy Session ID" row in the session menu.
		 *
		 * ui-workspace registers that row as id `session-id`, so asking the slot registry is enough — no version
		 * table to keep in sync. Anything unexpected (no service, no method, another shape) answers "no native row",
		 * which keeps our own entry visible: a duplicate is a cosmetic annoyance, a missing action is a lost feature.
		 *
		 * @returns true when the native row is registered.
		 */
		function hostCopiesSessionId() {
			try {
				const entries = slotsService?.entriesOfSlot?.(MENU_ITEM_SLOT);
				if (!Array.isArray(entries)) return false;
				return entries.some((entry) => entryId(entry) === NATIVE_SESSION_ID);
			} catch (_error) {
				return false;
			}
		}

		/** React subscription hook for the child switches (the settings page and the two submenus read through it). */
		function useChildItems() {
			const [items, setItems] = React.useState(readChildItems);
			React.useEffect(() => {
				const sync = () => setItems(readChildItems());
				sync();
				return subscribeChildItems(sync);
			}, []);
			return items;
		}
		// #endregion

		// #region Client service access
		/** Session list snapshot source (bound in apply): "opening marks as read", "copy working directory" and the error dot all read it. */
		let sessionsList;
		/** Client slot registry (bound in apply): used to ask whether the kernel ships its own menu rows. */
		let slotsService;
		/** Workspace list snapshot source (bound in apply): used to tell whether a row is archived. */
		let workspacesList;
		/** Workspace service (bound in apply): renaming, reordering, archiving and removing a project all go through it. */
		let workspacesService;
		/** Host Remote: deleting a session goes through `remote.sessionMenu`, opening a path through the official `remote.session`. */
		let sessionMenuRemote;
		let sessionRemote;
		/** Kernel Remote for choosing an export folder; absent in installs that do not mount it. */
		let directoryPickerRemote;
		/** This plugin's client context, used to remount the remote service when it is not ready at delete time. */
		let pluginCtx;

		/**
		 * Hook that reads one session row; returns undefined when the row does not exist.
		 * @param sessionId - session id.
		 * @returns the session row (with cwd and projectionValues), or undefined.
		 */
		function useSessionRow(sessionId) {
			return React.useSyncExternalStore(
				(listener) => (sessionsList === void 0 ? () => {} : sessionsList.subscribe(listener)),
				() => sessionsList?.getSnapshot()?.byId?.[sessionId],
				() => sessionsList?.getSnapshot()?.byId?.[sessionId]
			);
		}

		/** Cache of the archived set: the same Set is reused while the list snapshot is unchanged, so useSyncExternalStore does not re-render over and over. */
		let archivedCache = new Set();
		let archivedSource;

		function archivedSnapshot() {
			if (workspacesList === void 0) return archivedCache;
			const snapshot = workspacesList.getSnapshot();
			if (snapshot === archivedSource) return archivedCache;
			archivedSource = snapshot;
			archivedCache = new Set(Array.isArray(snapshot?.archivedSessionIds) ? snapshot.archivedSessionIds : []);
			return archivedCache;
		}

		/** Subscription hook for the set of archived session ids (the official code keeps the archived set in the workspace list). */
		function useArchivedIds() {
			return React.useSyncExternalStore(
				(listener) => (workspacesList === void 0 ? () => {} : workspacesList.subscribe(listener)),
				archivedSnapshot,
				archivedSnapshot
			);
		}

		/**
		 * Main view session id (undefined when there is no session list).
		 * @returns the session id or undefined.
		 */
		function currentMainSessionId() {
			if (sessionsList === void 0) return void 0;
			try {
				return mainSessionId(sessionsList.getSnapshot());
			} catch (_error) {
				return void 0;
			}
		}

		/**
		 * After deleting the session the main view is showing, put the main view back to a blank page (the official
		 * archive-current-session path does the same): ui-workspace's own `clearMain` must be called so its internal
		 * mainReference and selection are reset together.
		 */
		function clearMainView() {
			try {
				const uiWorkspace = pluginCtx?.get?.("uiWorkspace");
				if (typeof uiWorkspace?.clearMain === "function") uiWorkspace.clearMain();
			} catch (_error) {
				// Failing to clear it only leaves an empty view; it must not affect a delete that already succeeded.
			}
		}
		// #endregion

		// #region Open with
		/**
		 * Open-with targets available per working directory, cached until the plugin unmounts (the host is asked
		 * once per cwd). Bounded: one entry carries the base64 icons of every application.
		 */
		const applicationCache = new Map();

		/** How many working directories keep their open-with list; the menu itself never shows more than `APPLICATION_LIMIT`. */
		const APPLICATION_CACHE_LIMIT = 32;

		/**
		 * Store one directory's application list, dropping the oldest directories first (Map keeps insertion order).
		 * @param path - working directory.
		 * @param pending - the in-flight or settled application list.
		 */
		function applicationCacheSet(path, pending) {
			applicationCache.set(path, pending);
			while (applicationCache.size > APPLICATION_CACHE_LIMIT) {
				const oldest = applicationCache.keys().next().value;
				if (oldest === void 0) return;
				applicationCache.delete(oldest);
			}
		}

		/** Host platform (`darwin` / `win32` / …); asked once after the plugin mounts the Remote service, then kept. */
		let hostPlatform = "";

		/** Incremented on every Remote mount and unmount: used to drop late mount results instead of writing back a stale handle. */
		let remoteGeneration = 0;
		/** Maximum number of open-with entries in the submenu; it only guards against macOS returning a long list of handlers that blows up the menu, it does not trim a normal list. */
		const APPLICATION_LIMIT = 12;
		/**
		 * Which of the system-registered applications look like "for writing code": the official
		 * `workspacePathApplications` mixes in proxies, chat apps and unarchivers, so only editors / IDEs / terminals
		 * are kept here (the default application is always kept).
		 *
		 * ⚠️ This is a **supplementary channel**: removing an app from the host list **does not mean it cannot
		 * appear** — as long as it registered `public.folder` and its name matches this regex, it slips back in from
		 * here; `code` is a substring match, so names like OpenCode / ZCode hit it too.
		 */
		const DEVELOPER_APP_NAME = /terminal|iterm|warp|ghostty|kitty|alacritty|wezterm|hyper|tabby|xcode|visual studio|cursor|windsurf|zed|sublime|nova|textmate|bbedit|intellij|pycharm|webstorm|goland|clion|rider|rubymine|phpstorm|datagrip|android studio|fleet|emacs|vim|neovide|code/i;

		/**
		 * Normalize the system applications returned by the official service.
		 * @param entries - the return value of `workspacePathApplications`.
		 * @returns `[{ id, name, icon, source, isDefault }]`.
		 */
		function systemApplications(entries) {
			const list = [];
			for (const entry of entries) {
				if (typeof entry?.id !== "string" || entry.id === "") continue;
				list.push({
					id: entry.id,
					name: typeof entry?.name === "string" && entry.name !== "" ? entry.name : entry.id,
					icon: typeof entry?.icon === "string" ? entry.icon : "",
					source: "system",
					isDefault: entry.default === true
				});
			}
			return list;
		}

		/**
		 * Merge the "system handlers" with the "developer applications probed by the host", in this order: default
		 * application (Finder) → developer list → system-registered developer applications (to fill gaps); only one
		 * entry per path, and applications that are not registered, such as terminals and Xcode, can only come from
		 * the host list.
		 *
		 * @param system - system applications.
		 * @param catalog - developer applications probed by this plugin's host half.
		 * @returns the merged application array (already truncated to `APPLICATION_LIMIT`).
		 */
		function mergeApplications(system, catalog) {
			const seen = new Set();
			const merged = [];
			const push = (application) => {
				if (seen.has(application.id)) return;
				seen.add(application.id);
				merged.push(application);
			};
			for (const application of system) if (application.isDefault) push(application);
			for (const application of catalog) push(application);
			for (const application of system) {
				if (!application.isDefault && DEVELOPER_APP_NAME.test(application.name)) push(application);
			}
			return merged.slice(0, APPLICATION_LIMIT);
		}

		/**
		 * Ask the host which applications can open a path.
		 * @param path - working directory.
		 * @returns the application array (empty on failure or when not ready).
		 */
		function loadApplications(path) {
			const cached = applicationCache.get(path);
			if (cached !== void 0) return cached;
			const pending = (async () => {
				/* The official list is a Launch Services "which applications can open this folder" query on macOS.
				   On Windows it enumerates Shell handlers for the path's **extension** instead; a directory has
				   none, so it contributes nothing there — and a folder whose last segment contains a dot yields
				   handlers of that extension (Notepad, an unarchiver, whatever else registered it). Skip the
				   official channel on Windows and let this plugin's own host catalog drive the submenu. */
				const platform = await loadHostPlatform();
				const [system, catalog] = await Promise.all([
					platform === "win32" ? Promise.resolve([]) : loadSystemApplications(path),
					loadDeveloperApplications()
				]);
				const merged = mergeApplications(system, catalog);
				/* An empty result usually means the host half is not ready yet (the Remote service is not mounted) — do not cache it as "this directory has no usable application". */
				if (merged.length === 0) applicationCache.delete(path);
				return merged;
			})();
			applicationCacheSet(path, pending);
			return pending;
		}

		/**
		 * Official entry: which handlers are registered for that directory in Launch Services.
		 * @param path - working directory.
		 * @returns the system application array.
		 */
		async function loadSystemApplications(path) {
			if (sessionRemote === void 0) return [];
			try {
				const result = await sessionRemote.workspacePathApplications({ path });
				if (result?.ok !== true || !Array.isArray(result.value)) return [];
				return systemApplications(result.value);
			} catch (_error) {
				return [];
			}
		}

		/**
		 * This plugin's host entry: which IDEs / terminals are installed on this machine. The method does not exist
		 * yet when the host half has not been restarted, so the call fails — in that case it degrades to "only the
		 * system default application" instead of dropping the application section of the menu entirely.
		 *
		 * @returns the developer application array.
		 */
		async function loadDeveloperApplications() {
			if (sessionMenuRemote === void 0) return [];
			try {
				const result = await sessionMenuRemote.workspaceApplications();
				if (result?.ok !== true || !Array.isArray(result.value)) return [];
				return result.value
					.filter((entry) => typeof entry?.id === "string" && entry.id !== "")
					.map((entry) => ({
						id: entry.id,
						name: typeof entry?.name === "string" && entry.name !== "" ? entry.name : entry.id,
						icon: typeof entry?.icon === "string" ? entry.icon : "",
						source: "catalog",
						isDefault: false
					}));
			} catch (_error) {
				return [];
			}
		}

		/**
		 * Ask for the host platform once: the "Reveal in Finder" wording must follow the **host** platform — the open
		 * action runs on the host machine, and when the Web UI is accessed remotely the browser and the host may not
		 * be the same system, so `navigator.platform` cannot be used.
		 *
		 * @returns the platform string; an empty string when it could not be read or the call failed.
		 */
		async function loadHostPlatform() {
			if (hostPlatform !== "" || sessionMenuRemote === void 0) return hostPlatform;
			try {
				const result = await sessionMenuRemote.hostPlatform();
				if (result?.ok === true && typeof result.value === "string") hostPlatform = result.value;
			} catch (_error) {
				/* The method does not exist yet when the host half has not been restarted — fall back to the generic wording instead of blocking the menu. */
			}
			return hostPlatform;
		}

		/**
		 * Host platform (late is fine: components re-render once it arrives).
		 * @returns `darwin` / `win32` / `linux` / …, an empty string when unknown.
		 */
		function useHostPlatform() {
			const [value, setValue] = React.useState(hostPlatform);
			React.useEffect(() => {
				if (value !== "") return void 0;
				let alive = true;
				void loadHostPlatform().then((result) => {
					if (alive && result !== "") setValue(result);
				});
				return () => {
					alive = false;
				};
			}, [value]);
			return value;
		}

		/**
		 * Subscribe to the open-with targets of a path.
		 * @param path - working directory; nothing is queried when undefined.
		 * @returns the application array.
		 */
		function useApplications(path) {
			const [state, setState] = React.useState({ path: void 0, list: [] });
			React.useEffect(() => {
				if (path === void 0 || path === "") return void 0;
				let alive = true;
				void loadApplications(path).then((list) => {
					if (alive) setState({ path, list });
				});
				return () => {
					alive = false;
				};
			}, [path]);
			return state.path === path ? state.list : [];
		}

		/**
		 * The application list behind the "Open with" second-level switches in Settings.
		 *
		 * The settings page has no session and therefore no working directory, so only the path-independent
		 * developer catalog is listed here. Handlers that only show up for one directory come from Launch Services
		 * and have no row of their own; they stay on unless their id was switched off from this list.
		 *
		 * An empty list is the honest answer for every "no applications" case (host half not mounted yet, the probe
		 * failed, none of the probed applications is installed, non-macOS), and the settings page says so in words
		 * instead of showing an empty block.
		 *
		 * @returns the application array; empty until the host has answered.
		 */
		function useDeveloperApplications() {
			const [list, setList] = React.useState([]);
			React.useEffect(() => {
				let alive = true;
				void loadDeveloperApplications().then((applications) => {
					if (alive) setList(applications);
				});
				return () => {
					alive = false;
				};
			}, []);
			return list;
		}
		// #endregion

		// #region Delete dialog request state
		/** Pending delete request: `{mode:"one", sessionId, displayTitle}` or `{mode:"all", sessionIds}`; null when the dialog is not open. */
		let deleteRequest = null;
		/** Subscribers of the delete request. */
		const deleteListeners = new Set();

		function subscribeDelete(listener) {
			deleteListeners.add(listener);
			return () => {
				deleteListeners.delete(listener);
			};
		}

		function readDeleteRequest() {
			return deleteRequest;
		}

		/** Open the delete confirmation dialog. */
		function openDeleteDialog(request) {
			deleteRequest = request;
			for (const listener of [...deleteListeners]) listener();
		}

		/** Close the delete confirmation dialog (the caller blocks this while a delete is running). */
		function closeDeleteDialog() {
			if (deleteRequest === null) return;
			deleteRequest = null;
			for (const listener of [...deleteListeners]) listener();
		}
		// #endregion

		// #region Open failure overlay notice
		/**
		 * The most recent "open failed": `{ seq, text }`, null when there is none. The increasing `seq` is used as the
		 * key rather than the text — when the same failure happens twice in a row, an unchanged key makes React reuse
		 * the same Toast instance and the auto-dismiss timer never restarts.
		 */
		let openNotice = null;
		let openNoticeSeq = 0;
		const openNoticeListeners = new Set();

		function subscribeOpenNotice(listener) {
			openNoticeListeners.add(listener);
			return () => {
				openNoticeListeners.delete(listener);
			};
		}

		function readOpenNotice() {
			return openNotice;
		}

		/** Show an open-failure notice. */
		function showOpenFailure(message) {
			openNoticeSeq += 1;
			openNotice = { seq: openNoticeSeq, text: message };
			for (const listener of [...openNoticeListeners]) listener();
		}

		/** Clear it after the notice fades out (the Toast `onDone`). */
		function dismissOpenNotice() {
			if (openNotice === null) return;
			openNotice = null;
			for (const listener of [...openNoticeListeners]) listener();
		}

		/**
		 * Read a string outside React: prefer the `t` passed in by the caller (which follows the current language) and
		 * fall back to the Chinese source text.
		 *
		 * @param key - string key.
		 * @param params - values for `{name}` placeholders; no interpolation when omitted.
		 * @param t - the string function injected by the component.
		 * @returns the string in the current language.
		 */
		function text(key, params, t) {
			if (typeof t === "function") {
				const localized = t(key, params);
				if (typeof localized === "string" && localized !== "") return localized;
			}
			const fallback = zh[key] ?? key;
			if (params === void 0) return fallback;
			return fallback.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
		}
		// #endregion

		// #region Icons
		/**
		 * Eye icon used by "Mark as unread": the official icon set has no eye icon, so it is drawn in the official
		 * style (16-unit viewBox, fill=none, stroke=currentColor, stroke width 1).
		 */
		function EyeIcon({ size = 16, className }) {
			return h("svg", {
				width: size,
				height: size,
				className,
				viewBox: "0 0 16 16",
				fill: "none",
				xmlns: "http://www.w3.org/2000/svg",
				"aria-hidden": "true",
				strokeWidth: 1
			}, h("path", {
				d: "M1.5 8s2.5-4 6.5-4 6.5 4 6.5 4-2.5 4-6.5 4S1.5 8 1.5 8Z",
				stroke: "currentColor",
				strokeLinejoin: "round"
			}), h("circle", {
				cx: 8,
				cy: 8,
				r: 1.75,
				stroke: "currentColor"
			}));
		}
		// #endregion

		// #region Settings section
		/**
		 * The switch rows: `[switch key, string key prefix]`.
		 *
		 * The label is always `<prefix>.label` and the second line is always `<prefix>.hint`.
		 */
		const SETTINGS_ROWS = [
			["markUnread", "settings.markUnread"],
			["copy", "settings.copy"],
			["export", "settings.export"],
			["reveal", "settings.reveal"],
			["openWith", "settings.openWith"],
			["delete", "settings.delete"],
			["deleteArchived", "settings.deleteArchived"],
			["statusDots", "settings.statusDots"],
			["hoverInfo", "settings.hoverInfo"],
			["projectMenu", "settings.projectMenu"]
		];

		/** Child rows of the copy group: `[child key, string key]`; the strings are the same ones the submenu uses. */
		const COPY_CHILD_ROWS = [["sessionId", "menu.copyId"], ["cwd", "menu.copyPath"]];

		/**
		 * One second-level switch row.
		 *
		 * The row stays visible (dimmed) while the group's own switch is off, because the choice is remembered and
		 * comes back with the group; only the input is refused, and the tooltip says why.
		 *
		 * @param group - `copy` / `openWith`.
		 * @param childKey - child key (`sessionId` / `cwd` / an application id).
		 * @param label - the row's text.
		 * @param checked - current value.
		 * @param locked - true while the parent switch is off.
		 * @param groupLabel - the parent's text, for the locked tooltip.
		 * @param t - string function.
		 * @returns the row element.
		 */
		function settingsChildRow(group, childKey, label, checked, locked, groupLabel, t) {
			return h("div", {
				key: childKey,
				className: "dsm-settings-child",
				"data-session-menu-child": `${group}:${childKey}`,
				"data-locked": locked ? "true" : void 0
			}, h("div", { className: "dsm-settings-child-label" }, label), h(primitives.Switch, {
				checked,
				disabled: locked,
				className: "dsm-switch-child",
				label,
				title: locked ? t("settings.childLocked", { name: groupLabel }) : void 0,
				onChange: (next) => setChildItem(group, childKey, next)
			}));
		}

		/**
		 * The second-level block of one expandable group, mounted right below the group's row.
		 *
		 * The copy group lists its two fixed entries; the open-with group lists whatever the host probes, and when
		 * that list is empty (host half not mounted yet, no supported application installed) it shows one line saying so instead of an empty
		 * shell — a group with no applications must not look like a broken one.
		 *
		 * @param group - `copy` / `openWith`.
		 * @param items - the top-level switch snapshot (whether the parent is on).
		 * @param children - the child switch snapshot.
		 * @param applications - the host-probed application catalog (open-with only).
		 * @param groupLabel - the parent's text, for the locked tooltip.
		 * @param t - string function.
		 * @returns the block element.
		 */
		function settingsChildBlock(group, items, children, applications, groupLabel, t) {
			const locked = items[group] === false;
			/* The copy child that the kernel already provides defaults to off — the Settings switch says so, and turning
			   it on is how a user gets our own row back (or keeps both). */
			const nativeId = hostCopiesSessionId();
			const rows = group === "copy"
				? COPY_CHILD_ROWS.map(([childKey, labelKey]) => settingsChildRow(group, childKey, t(labelKey), childItemOn(children, group, childKey, !(childKey === "sessionId" && nativeId)), locked, groupLabel, t))
				: applications.map((application) => settingsChildRow(group, application.id, appName(application, t), childItemOn(children, group, application.id), locked, groupLabel, t));
			if (rows.length === 0) rows.push(h("div", { key: "empty", className: "dsm-settings-empty" }, t("settings.appsUnavailable")));
			return h("div", { className: "dsm-settings-children", "data-session-menu-children": group }, rows);
		}

		/**
		 * This plugin's page in Settings: one switch per menu entry / row decoration.
		 *
		 * The switches write straight to the browser store instead of staging a form — they are a view preference,
		 * not deployment configuration, and every seat subscribes to the same store, so a flip takes effect while the
		 * settings panel is still open (no save button, no restart).
		 *
		 * The two groups that own a submenu carry a triangle left of their title: only those rows can be folded, so
		 * the other six keep exactly the layout they had. Both groups start unfolded, and folding is page-local state
		 * (nothing about it is stored).
		 *
		 * Every row is a label plus a hint line, and each group's children sit in an inset block behind a vertical
		 * guide, so a second-level switch is never mistaken for another top-level one.
		 *
		 * @param props - the framework's standard slot props; only `t` (bound to this namespace) is used.
		 */
		function SettingsSection({ t }) {
			const items = useItems();
			const children = useChildItems();
			const applications = useDeveloperApplications();
			const [expanded, setExpanded] = React.useState(() => new Set(CHILD_GROUPS));
			const toggleExpanded = (key) => setExpanded((previous) => {
				const next = new Set(previous);
				if (next.has(key)) next.delete(key);
				else next.add(key);
				return next;
			});
			return h("section", { className: "dsm-settings" },
				h("h2", { className: "dsm-settings-title" }, t("settings.title")),
				h("div", { className: "dsm-settings-list" }, SETTINGS_ROWS.map(([key, prefix]) => {
					const groupLabel = t(`${prefix}.label`);
					const open = expanded.has(key);
					const expandable = CHILD_GROUPS.includes(key);
					const column = [expandable ? h("div", { className: "dsm-settings-label-row" }, h("button", {
						type: "button",
						className: "dsm-settings-expander",
						"data-session-menu-expander": key,
						"data-expanded": open ? "true" : "false",
						"aria-expanded": open,
						"aria-label": t(open ? "settings.collapse" : "settings.expand"),
						onClick: () => toggleExpanded(key)
					}, h(primitives.IconTriangleRightFillRegular, { className: "dsm-settings-triangle" })), h("div", { className: "dsm-settings-label" }, groupLabel)) : h("div", { className: "dsm-settings-label" }, groupLabel)];
					column.push(h("div", { className: "dsm-settings-hint" }, t(`${prefix}.hint`)));
					return h(Fragment, { key },
						h("div", {
							className: "dsm-settings-row",
							"data-session-menu-setting": key
						}, h("div", { className: "dsm-settings-copy" }, ...column),
						h(primitives.Switch, {
							checked: items[key] !== false,
							label: groupLabel,
							onChange: (next) => setItem(key, next)
						})),
						expandable && open ? settingsChildBlock(key, items, children, applications, groupLabel, t) : null);
				})));
		}
		// #endregion

		// #region Settings nav icon
		/**
		 * Navigation glyph for this plugin's own settings section.
		 *
		 * DSH 0.2.2 declares the list slot `settings.section.icon` (root scope, inline): an entry is
		 * addressed by the id of the `settings.section` it belongs to, the shell keeps owning the button
		 * and the label, and a section without an entry keeps the shipped glyph. Contributing here
		 * therefore replaces the fallback gear instead of stacking a second glyph beside it — the
		 * DOM-marker plus `::before` workaround this plugin used on 0.2.1 is gone.
		 *
		 * @param props.size - square edge in pixels requested by the settings nav row.
		 * @param props.active - whether the settings row is the selected one; the glyph only uses currentColor, so it follows the shell.
		 * @returns the plugin glyph as a single-colour mask box.
		 */
		function SettingsNavIcon({ size }) {
			const edge = typeof size === "number" && size > 0 ? size : 16;
			return h("span", {
				className: SETTINGS_NAV_GLYPH_CLASS,
				"aria-hidden": "true",
				style: { width: `${edge}px`, height: `${edge}px` }
			});
		}
		// #endregion

		// #region Menu item components
		/**
		 * Extract the menu close function; the menu item framework injects the useMenuOpenState hook as a prop.
		 * @param useMenuOpenState - the menu open/close hook injected by the framework.
		 * @returns the function that closes the menu.
		 */
		function menuCloser(useMenuOpenState) {
			if (typeof useMenuOpenState !== "function") return void 0;
			const state = useMenuOpenState();
			return Array.isArray(state) && typeof state[1] === "function" ? state[1] : void 0;
		}

		/** Menu item: mark as unread / mark as read. */
		function MarkUnreadMenuItem({ sessionId, useMenuOpenState, t }) {
			const unread = useUnreadIds();
			const marked = unread.has(sessionId);
			const closeMenu = menuCloser(useMenuOpenState);
			if (useItems().markUnread === false) return null;
			return h(primitives.MenuItemButton, {
				icon: marked ? h(primitives.IconCheckOutlineRegular) : h(EyeIcon),
				onSelect: () => {
					if (marked) markRead(sessionId);
					else markUnread(sessionId);
					closeMenu?.(false);
				}
			}, marked ? t("menu.markRead") : t("menu.markUnread"));
		}

		// #region Submenu
		/**
		 * Compute the submenu panel position: by default it sits to the right of the trigger row with its bottom edge
		 * aligned to the row's bottom edge (the same geometry as the official data-driven menu's .submenu); it flips to
		 * the left when there is no room on the right, and is pulled back inside when it overflows the viewport.
		 * @param anchor - snapshot of the trigger row's getBoundingClientRect.
		 * @param size - the measured panel size; null until it has been measured.
		 * @returns `{ left, top, side }`.
		 */
		function panelGeometry(anchor, size) {
			const margin = 12;
			const gap = 10;
			const viewportWidth = globalThis.innerWidth ?? 0;
			const viewportHeight = globalThis.innerHeight ?? 0;
			const width = size?.width ?? 0;
			const height = size?.height ?? 0;
			const fitsRight = viewportWidth === 0 || width === 0 || anchor.right + gap + width <= viewportWidth - margin;
			const left = fitsRight ? anchor.right + gap : Math.max(margin, anchor.left - gap - width);
			let top = anchor.bottom - height - 4;
			if (top < margin) top = Math.max(margin, anchor.top - 4);
			if (height > 0 && top + height > viewportHeight - margin) top = Math.max(margin, viewportHeight - margin - height);
			return { left, top, side: fitsRight ? "right" : "left" };
		}

		/**
		 * Menu item with a submenu panel: a slot seat can only add nodes to the official menu's children and cannot use
		 * the data-driven menu's submenu, so it is drawn by hand.
		 *
		 * The panel is positioned with `position:fixed`: there is no new fixed containing block inside the menu, so
		 * `.viewport` cannot clip it; a 10px transparent bridge connects the row and the panel, and the panel is a
		 * descendant of this component, so moving the pointer over does not fire pointerleave and the parent menu's
		 * closeOnPointerLeave does not close the menu.
		 *
		 * @param props - `{ icon, label, items, useMenuOpenState }`; items is `[{key, label, icon, run}]`.
		 */
		function SubmenuMenuItem({ icon, label, items, useMenuOpenState }) {
			const closeMenu = menuCloser(useMenuOpenState);
			const [anchor, setAnchor] = React.useState(null);
			const [size, setSize] = React.useState(null);
			const rowRef = React.useRef(null);
			const panelRef = React.useRef(null);
			React.useLayoutEffect(() => {
				if (anchor === null) return;
				const node = panelRef.current;
				if (node === null) return;
				const box = node.getBoundingClientRect();
				if (size === null || size.width !== box.width || size.height !== box.height) setSize({ width: box.width, height: box.height });
			});
			const disabled = items.length === 0;
			const openPanel = () => {
				const node = rowRef.current;
				if (node === null) return;
				const box = node.getBoundingClientRect();
				setAnchor({ top: box.top, right: box.right, bottom: box.bottom, left: box.left });
			};
			const closePanel = () => {
				setAnchor(null);
				setSize(null);
			};
			const geometry = anchor === null ? null : panelGeometry(anchor, size);
			const bridgeTop = anchor === null || geometry === null ? 0 : Math.min(anchor.top, geometry.top);
			return h("div", {
				className: "dsm-submenu-host",
				onPointerEnter: disabled ? void 0 : openPanel,
				onPointerLeave: closePanel
			}, h("button", {
				ref: rowRef,
				type: "button",
				role: "menuitem",
				className: "dsm-menu-row",
				disabled,
				"aria-haspopup": "menu",
				"aria-expanded": geometry !== null,
				onFocus: disabled ? void 0 : openPanel,
				onClick: (event) => {
					event.stopPropagation();
					if (disabled) return;
					if (geometry === null) openPanel();
					else closePanel();
				}
			}, h("span", { className: "dsm-menu-icon" }, icon), h("span", { className: "dsm-menu-label" }, label), h("span", {
				className: "dsm-menu-chevron",
				"aria-hidden": "true"
			}, h(primitives.IconChevronRightOutlineRegular, { size: 14 }))), geometry === null ? null : h(Fragment, null, h("div", {
				className: "dsm-submenu-bridge",
				style: {
					left: anchor.right,
					top: bridgeTop,
					width: 10,
					height: Math.max(anchor.bottom, geometry.top + (size?.height ?? 0)) - bridgeTop
				}
			}), h(primitives.MenuSurface, {
				ref: panelRef,
				role: "menu",
				className: "dsm-submenu",
				style: { left: geometry.left, top: geometry.top }
			}, items.map((entry) => h(primitives.MenuItemButton, {
				key: entry.key,
				icon: entry.icon,
				onSelect: () => {
					closePanel();
					closeMenu?.(false);
					entry.run();
				}
			}, entry.label)))));
		}

		/** Menu item: copy (submenu: session ID / working directory). */
		function CopySubmenuMenuItem({ sessionId, useMenuOpenState, t }) {
			const row = useSessionRow(sessionId);
			const children = useChildItems();
			const cwd = typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : void 0;
			const items = [{
				key: "id",
				label: t("menu.copyId"),
				icon: h(primitives.IconCopyOutlineRegular),
				run: () => {
					void primitives.writeClipboard(sessionId);
				}
			}];
			if (cwd !== void 0) items.push({
				key: "cwd",
				label: t("menu.copyPath"),
				icon: h(primitives.IconFolderOpenRegular),
				run: () => {
					void primitives.writeClipboard(cwd);
				}
			});
			if (useItems().copy === false) return null;
			/* The kernel ships its own "copy Session ID" row, so our identical entry stays off until the user asks for
			   it in Settings — an untouched entry reads as "default", never as "the user turned this off". */
			const nativeId = (key) => key === "id" && hostCopiesSessionId();
			/* Second-level switches: an entry switched off in Settings leaves no row behind, and a group whose entries
			   are all off leaves no trigger either — the separator goes with it. */
			const visible = items.filter((entry) => childItemOn(children, "copy", COPY_CHILD_KEYS[entry.key], !nativeId(entry.key)));
			if (visible.length === 0) return null;
			const closeMenu = menuCloser(useMenuOpenState);
			/* One entry left is not a submenu: a second level holding a single row costs a click and hides the label it
			   would have shown, so that row moves up and keeps its own icon and text. */
			if (visible.length === 1) {
				const [only] = visible;
				return h(Fragment, null,
					h(MenuSeparator),
					h(primitives.MenuItemButton, {
						icon: only.icon,
						onSelect: () => {
							closeMenu?.(false);
							only.run();
						}
					}, only.label));
			}
			return h(Fragment, null,
				h(MenuSeparator),
				h(SubmenuMenuItem, {
					icon: h(primitives.IconCopyOutlineRegular),
					label: t("menu.copy"),
					items: visible,
					useMenuOpenState
				}));
		}
		// #endregion

		/** Menu item: reveal the working directory in Finder. */
		function RevealMenuItem({ sessionId, useMenuOpenState, t }) {
			const row = useSessionRow(sessionId);
			const platform = useHostPlatform();
			const closeMenu = menuCloser(useMenuOpenState);
			const cwd = typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : void 0;
			if (useItems().reveal === false) return null;
			if (cwd === void 0) return null;
			return h(primitives.MenuItemButton, {
				icon: h(primitives.IconBrowseOutlineRegular),
				onSelect: () => {
					closeMenu?.(false);
					void openPath(cwd, { t });
				}
			}, t(REVEAL_LABEL_KEYS[platform] ?? "menu.reveal"));
		}

		/**
		 * Read one Remote call result: the client Remote layer folds every call into `{ ok: true, value }` or
		 * `{ ok: false, error }`, and a `RemoteError` thrown by the host only lands in `error` and is **not rethrown**;
		 * this plugin's own host methods put another `{ ok, error }` inside `value` to report the business result — so
		 * "the call succeeded" does not mean "the thing was done", and both layers must be checked.
		 *
		 * @param result - the Remote call result.
		 * @returns `{ ok, value, message }`; on failure `message` is the one line shown to the user (may be empty).
		 */
		function readRemoteResult(result) {
			if (result === null || typeof result !== "object") return { ok: false, value: void 0, message: "" };
			if (result.ok !== true) {
				const message = result.error?.message;
				return { ok: false, value: void 0, message: typeof message === "string" ? message : "" };
			}
			return { ok: true, value: result.value, message: "" };
		}

		/**
		 * Call a host method, folding protocol-layer failures (`ok:false` / a thrown error) and business-layer failures
		 * (`value.ok`) into a single line.
		 * @param invoke - a no-argument callback that issues the Remote call.
		 * @returns `{ ok, value, message }`.
		 */
		async function callHost(invoke) {
			let result;
			try {
				result = await invoke();
			} catch (error) {
				return { ok: false, value: void 0, message: error instanceof Error ? error.message : String(error) };
			}
			return readRemoteResult(result);
		}

		/**
		 * "Reveal in Finder" changes name per host platform: Finder on macOS, File Explorer on Windows, and the generic
		 * `menu.reveal` string everywhere else.
		 */
		const REVEAL_LABEL_KEYS = {
			darwin: "menu.revealFinder",
			win32: "menu.revealExplorer"
		};

		/**
		 * Host failure code → string key: the host only guarantees that `code` is stable, and the English sentence in
		 * `error` is a fallback for logs and unknown consumers; **a code missing from this table always falls back to
		 * the host's own text** (the stderr reported by macOS `open`, for instance — that is the system talking and
		 * cannot be translated).
		 */
		const HOST_FAILURE_KEYS = {
			"session-id-required": "host.sessionIdRequired",
			"session-ids-required": "host.sessionIdsRequired",
			"path-unverified": "host.pathUnverified",
			"application-required": "host.applicationRequired",
			"batch-failed": "host.batchFailed",
			"remove-failed": "host.removeFailed",
			"export-path-invalid": "host.exportPathInvalid",
			"export-name-invalid": "host.exportNameInvalid",
			"export-write-failed": "host.exportWriteFailed",
			"reveal-failed": "host.revealFailed",
			"workspace-unavailable": "host.workspaceUnavailable",
			"workspace-create-failed": "host.workspaceCreateFailed",
			"relink-failed": "host.relinkFailed"
		};

		/**
		 * A business failure reported by this plugin's own host method inside `value`: translate the error code first
		 * and only use the host's own text when there is no code.
		 * @param value - the host return value.
		 * @param t - the string function injected by the component.
		 * @returns the one line shown to the user (may be empty).
		 */
		function businessFailure(value, t) {
			if (value === null || typeof value !== "object") return "";
			const key = typeof value.code === "string" ? HOST_FAILURE_KEYS[value.code] : void 0;
			if (key !== void 0) return text(key, void 0, t);
			return typeof value.error === "string" ? value.error : "";
		}

		/**
		 * Ask the host to open a path (without an application it opens the system default way): applications registered
		 * with the system go through the official `session.openWorkspacePath`, while the ones in this plugin's list
		 * (terminals, Xcode — not registered) go through `sessionMenu.openWorkspaceWith`.
		 *
		 * Every failure shows an overlay notice — an application that fails to start or a path the host refuses to
		 * verify is otherwise invisible, and the user just thinks the click did nothing.
		 *
		 * @param path - target path.
		 * @param options - `{ action, application, source, t }`.
		 */
		async function openPath(path, options) {
			const say = (key, params) => text(key, params, options?.t);
			const failed = (message) => {
				showOpenFailure(message === "" ? say("open.failed") : say("open.failedWith", { message }));
			};
			const application = options?.application;
			if (application !== void 0 && options?.source === "catalog") {
				if (sessionMenuRemote === void 0) {
					showOpenFailure(say("open.unavailable"));
					return;
				}
				const call = await callHost(() => sessionMenuRemote.openWorkspaceWith(path, application));
				if (!call.ok) {
					failed(call.message);
					return;
				}
				const value = call.value;
				if (value === null || typeof value !== "object" || value.ok !== true) failed(businessFailure(value, options?.t));
				return;
			}
			if (sessionRemote === void 0) {
				showOpenFailure(say("open.unavailable"));
				return;
			}
			const call = await callHost(() => sessionRemote.openWorkspacePath({
				path,
				...options?.action === void 0 ? {} : { action: options.action },
				...application === void 0 ? {} : { application }
			}));
			if (!call.ok) failed(call.message);
		}

		/** Menu group separator (a bit more visible than the official 0.5px hairline, see the STYLE comment). */
		function MenuSeparator() {
			return h("div", { className: "dsm-sep", role: "separator" });
		}

		/**
		 * The application names that must follow the **interface language** (the key is the lowercase file name
		 * without its extension: `.app` on macOS, `.exe` on Windows): the host's `name` comes from the system
		 * (`displayNameAtPath()` on macOS), which follows the **system language**, so it keeps the system's own
		 * wording after the interface is switched to English; everything else goes through `appName()`.
		 */
		const APP_NAME_KEYS = {
			finder: "app.finder",
			terminal: "app.terminal",
			explorer: "app.explorer",
			wt: "app.windowsTerminal",
			cmd: "app.commandPrompt",
			powershell: "app.powershell"
		};

		/**
		 * The name an application shows in the menu: known applications → the interface-language dictionary; the rest →
		 * the application file name (independent of the system language); only entries without a usable path fall back to
		 * the `name` given by the host.
		 *
		 * @param application - `{ id, name }`; `id` is the absolute application path (.app or .exe).
		 * @param t - the string function injected by the component.
		 * @returns the display name.
		 */
		function appName(application, t) {
			const id = typeof application?.id === "string" ? application.id : "";
			const file = id.split(/[\\/]/).pop() ?? "";
			const base = file.endsWith(".app")
				? file.slice(0, -".app".length)
				: file.endsWith(".exe")
					? file.slice(0, -".exe".length)
					: "";
			if (base !== "") {
				const key = APP_NAME_KEYS[base.toLowerCase()];
				return key === void 0 ? base : t(key);
			}
			return typeof application?.name === "string" && application.name !== "" ? application.name : id;
		}

		/** Menu item: open with (submenu: one entry per available application). */
		function OpenWithSubmenuMenuItem({ sessionId, useMenuOpenState, t }) {
			const row = useSessionRow(sessionId);
			const children = useChildItems();
			const cwd = typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : void 0;
			const applications = useApplications(cwd);
			const items = applications.map((application) => ({
				key: application.id,
				label: t("menu.openWith", { name: appName(application, t) }),
				// The application icon is a 32×32 PNG data URL rendered by the host with JXA; falls back to the generic arrow when absent.
				icon: typeof application.icon === "string" && application.icon !== ""
					? h("img", { className: "dsm-app-icon", src: application.icon, alt: "" })
					: h(primitives.IconRightUpOutlineRegular),
				run: () => {
					void openPath(cwd, { application: application.id, source: application.source, t });
				}
			}));
			if (useItems().openWith === false) return null;
			/* Second-level switches: an application switched off in Settings is not listed. Unlike the copy group the
			   trigger row stays when nothing is left — an empty list usually means the host half is not ready yet, and
			   dropping the entry entirely would then look like the plugin lost the feature (see loadDeveloperApplications). */
			const visible = items.filter((entry) => childItemOn(children, "openWith", entry.key));
			return h(SubmenuMenuItem, {
				icon: h(primitives.IconRightUpOutlineRegular),
				label: t("menu.openWithTitle"),
				items: visible,
				useMenuOpenState
			});
		}

		/** Menu item: permanently delete the session (danger color, opens the confirmation dialog). */
		function DeleteMenuItem({ sessionId, displayTitle, useMenuOpenState, t }) {
			const closeMenu = menuCloser(useMenuOpenState);
			if (useItems().delete === false) return null;
			return h(Fragment, null,
				h(MenuSeparator),
				h(primitives.MenuItemButton, {
					icon: h(primitives.IconTrashOutlineRegular),
					danger: true,
					onSelect: () => {
						closeMenu?.(false);
						openDeleteDialog({ mode: "one", sessionId, displayTitle: typeof displayTitle === "string" && displayTitle !== "" ? displayTitle : sessionId });
					}
				}, t("menu.delete")));
		}

		/**
		 * Menu item: delete all archived sessions (only appears for an archived row): the official UI hides archived
		 * sessions behind the "show archived only" filter and right-clicking each one is too slow; the workspace header
		 * row (the row holding the filter menu) has no slot, so the plugin cannot get in, see DESIGN.md limitation 6.
		 */
		function DeleteArchivedMenuItem({ sessionId, useMenuOpenState, t }) {
			const archived = useArchivedIds();
			const closeMenu = menuCloser(useMenuOpenState);
			if (useItems().deleteArchived === false) return null;
			if (!archived.has(sessionId) || archived.size === 0) return null;
			return h(primitives.MenuItemButton, {
				icon: h(primitives.IconTrashOutlineRegular),
				danger: true,
				onSelect: () => {
					closeMenu?.(false);
					openDeleteDialog({ mode: "all", sessionIds: [...archived] });
				}
			}, t("menu.deleteArchived"));
		}
		// #endregion

		// #region Seats on the session row
		/**
		 * Extra information in the session row hover card: working directory, last error, unread mark; inserted between
		 * the relative time and the status row of the official hover card, reusing its font size and palette, and only
		 * adding what the official card does not have.
		 */
		function SessionHoverInfo({ sessionId, t }) {
			const row = useSessionRow(sessionId);
			const unread = useUnreadIds();
			const status = row?.projectionValues?.sessionMenuStatus;
			const cwd = typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : void 0;
			const message = typeof status?.message === "string" && status.message !== "" ? status.message : void 0;
			if (useItems().hoverInfo === false) return null;
			const lines = [];
			if (cwd !== void 0) lines.push(h("div", {
				key: "cwd",
				className: "dsm-hover-status",
				title: cwd
			}, h(primitives.IconFolderOpenRegular, { size: 14 }), h("span", { className: "dsm-hover-path" }, cwd)));
			if (status?.phase === "error") lines.push(h(HoverErrorLine, {
				key: "error",
				message,
				t
			}));
			if (unread.has(sessionId)) lines.push(h("div", {
				key: "unread",
				className: "dsm-hover-status"
			}, h("span", { className: "dsm-dot" }), h("span", null, t("hover.unread"))));
			if (lines.length === 0) return null;
			return h("div", { className: "dsm-hover-lines" }, lines);
		}

		/**
		 * The hover card's error row: the last error plus a button that copies the **whole** message.
		 *
		 * The card truncates what it shows, so the copy is the only way to get the real text out — and that text is
		 * what a user pastes into a bug report. Feedback lives in the button's own tooltip instead of the overlay
		 * notice: the card is gone the moment the pointer leaves the row, so a toast would outlive its cause.
		 *
		 * @param props - `{ message, t }`; `message` is undefined when the failure carried no text.
		 */
		function HoverErrorLine({ message, t }) {
			const [copied, setCopied] = React.useState(false);
			React.useEffect(() => {
				if (!copied) return void 0;
				const timer = setTimeout(() => setCopied(false), 1500);
				return () => clearTimeout(timer);
			}, [copied]);
			const full = message === void 0 ? t("status.error") : message;
			return h("div", { className: "dsm-hover-status" },
				h(primitives.StateDot, { state: "error" }),
				h("span", null, message === void 0 ? t("status.error") : t("status.errorWith", { message })),
				h(primitives.Tooltip, {
					label: copied ? t("hover.copied") : t("hover.copyError"),
					side: "bottom",
					align: "end",
					delayMs: 300
				}, h("button", {
					type: "button",
					className: "dsm-icon-button dsm-hover-copy",
					"aria-label": t("hover.copyError"),
					onClick: (event) => {
						event.stopPropagation();
						void primitives.writeClipboard(full);
						setCopied(true);
					}
				}, h(primitives.IconCopyOutlineRegular, { size: 12 }))));
		}

		/**
		 * Seat at the start of a session row: the red error dot first, then the blue unread dot.
		 *
		 * The seat is not rendered while the session row's main status is not idle (running / pending / finished
		 * unread) — that is decided by a rendering branch in ui-workspace and this plugin cannot get around it, see
		 * DESIGN.md limitation 1.
		 */
		function SessionRowLeadingMark({ sessionId, t }) {
			const row = useSessionRow(sessionId);
			const unread = useUnreadIds();
			const status = row?.projectionValues?.sessionMenuStatus;
			const phase = typeof status?.phase === "string" ? status.phase : "idle";
			if (useItems().statusDots === false) return null;
			if (phase === "error") {
				const message = typeof status?.message === "string" && status.message !== "" ? status.message : t("status.error");
				return h("span", {
					className: "dsm-dot",
					"data-tone": "error",
					"data-session-menu-mark": "error",
					title: t("status.errorWith", { message })
				});
			}
			if (!unread.has(sessionId)) return null;
			return h("span", {
				className: "dsm-dot",
				"data-session-menu-mark": "unread",
				title: t("status.unread")
			});
		}

		/**
		 * One-click delete button inside a session row: only appears for archived rows — the in-row seat is rendered for
		 * archived rows too (ui-workspace only blocks blank rows).
		 */
		function SessionRowDeleteButton({ sessionId, displayTitle, t }) {
			const archived = useArchivedIds();
			if (useItems().delete === false) return null;
			if (!archived.has(sessionId)) return null;
			return h(primitives.Tooltip, {
				label: t("menu.delete"),
				side: "bottom",
				align: "end",
				delayMs: 500
			}, h("button", {
				type: "button",
				className: "dsm-icon-button",
				"data-tone": "danger",
				"aria-label": t("menu.delete"),
				onClick: (event) => {
					event.stopPropagation();
					openDeleteDialog({ mode: "one", sessionId, displayTitle: typeof displayTitle === "string" && displayTitle !== "" ? displayTitle : sessionId });
				}
			}, h(primitives.IconTrashOutlineRegular, { size: 14 })));
		}

		/**
		 * "Delete all archived sessions" button in the "Workspaces" header row: ui-workspace leaves no slot in the
		 * header row, so it has to be mounted into the DOM directly, and its only dependency is the CSS module's
		 * **local class name** `sectionHeader` (the build-time hash prefix changes between versions, the local name is
		 * stable). It hides silently when the anchor is missing, the header row is too narrow, or the current view
		 * still has unarchived rows; the entry with the same name in the session row context menu is always available.
		 */
		const HEADER_ANCHOR = '[class*="sectionHeader"]';
		const HEADER_BUTTON_ATTR = "data-session-menu-header";
		const HEADER_MIN_WIDTH = 150;
		/** The same artwork as primitives' IconTrashOutlineRegular, needed here as a string that can go into a native DOM node. */
		const TRASH_ARTWORK = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" stroke-width="1">' +
			'<path d="M1.28149 3.88831H14.7187" stroke="currentColor"></path>' +
			'<path d="M5.41602 3.88833V2.47962C5.41602 2.29282 5.52492 2.11366 5.71876 1.98157C5.9126 1.84948 6.17551 1.77527 6.44964 1.77527H9.55053C9.82466 1.77527 10.0876 1.84948 10.2814 1.98157C10.4753 2.11366 10.5842 2.29282 10.5842 2.47962V3.88833" stroke="currentColor"></path>' +
			'<path d="M2.57349 3.88831L3.19366 13.2943C3.21937 13.5502 3.33952 13.7872 3.53065 13.9593C3.72178 14.1313 3.97016 14.2259 4.22729 14.2246H11.7728C12.0299 14.2259 12.2783 14.1313 12.4694 13.9593C12.6605 13.7872 12.7807 13.5502 12.8064 13.2943L13.4266 3.88831" stroke="currentColor"></path>' +
			'<path d="M6.44946 6.98926V11.1238" stroke="currentColor"></path>' +
			'<path d="M9.55054 6.98926V11.1238" stroke="currentColor"></path>' +
			'</svg>';

		/**
		 * Whether every currently visible session row is an archived row — i.e. the user is in the "show archived only"
		 * view (or all sessions happen to be archived). Neither the header row nor the filter state exposes an
		 * interface, so it is inferred from the rows' `data-row-key`.
		 * @param archived - the set of archived session ids.
		 * @returns whether the bulk delete entry may be shown.
		 */
		function archivedRowsOnly(archived) {
			if (archived.size === 0) return false;
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return false;
			let rows;
			try {
				rows = document.querySelectorAll('[data-row-key^="session:"]');
			} catch (_error) {
				return false;
			}
			if (rows.length === 0) return false;
			for (let index = 0; index < rows.length; index += 1) {
				const key = rows[index].getAttribute("data-row-key") ?? "";
				if (!archived.has(key.slice("session:".length))) return false;
			}
			return true;
		}

		/**
		 * Mount the bulk delete button into the workspace header row; returns a cleanup function.
		 * @param ctx - the client plugin context (used to read strings).
		 * @returns a cleanup function that removes the button and every listener.
		 */
		function installHeaderButton(ctx) {
			if (typeof document === "undefined" || document.body === void 0 || document.body === null) return () => {};
			const bound = typeof ctx.locale?.bind === "function" ? ctx.locale.bind(NS) : null;
			const labelOf = (count) => (bound === null ? `Delete archived (${count})` : bound("menu.deleteArchivedCount", { n: count }));
			const button = document.createElement("button");
			button.type = "button";
			button.className = "dsm-header-button";
			button.setAttribute("data-tone", "danger");
			button.setAttribute(HEADER_BUTTON_ATTR, "");
			button.innerHTML = TRASH_ARTWORK;
			button.addEventListener("click", (event) => {
				event.stopPropagation();
				openDeleteDialog({ mode: "all", sessionIds: [...archivedSnapshot()] });
			});
			/**
			 * The workspace header row, told apart from the identically named header class of other panels
			 * (`dsh-client-ui-jobs` uses the same CSS-module local name) by requiring a session row inside it.
			 * @returns the header element to mount into, or null when the workspace header is not on screen.
			 */
			const findHeaderAnchor = () => {
				if (typeof document.querySelectorAll !== "function") return null;
				const candidates = document.querySelectorAll(HEADER_ANCHOR);
				for (const candidate of candidates) {
					/* The header itself is a 36px title row; the session rows live next to it in the same section
					   container, which is what tells the workspace header apart from jobs' identically named one. */
					const scope = candidate.parentElement ?? candidate.parentNode ?? candidate;
					if (typeof scope.querySelector !== "function") continue;
					if (scope.querySelector('[data-row-key^="session:"]') !== null) return candidate;
				}
				return null;
			};
			/** The current anchor (the header row that actually holds session rows); `sync` refreshes it every time. */
			let anchorNode = null;
			const sync = () => {
				const anchor = findHeaderAnchor();
				anchorNode = anchor;
				/* Switched off: the button leaves the DOM entirely (a hidden node would still be a rendered shell). */
				if (readItems().deleteArchived === false || anchor === null) {
					if (button.parentNode !== null && button.parentNode !== void 0) button.remove();
					return;
				}
				if (button.parentNode !== anchor) anchor.appendChild(button);
				const archived = archivedSnapshot();
				const show = archived.size > 0 && anchor.clientWidth >= HEADER_MIN_WIDTH && archivedRowsOnly(archived);
				button.style.display = show ? "" : "none";
				if (show) {
					const label = labelOf(archived.size);
					button.title = label;
					button.setAttribute("aria-label", label);
				}
			};
			/** The global DOM changes every frame (streaming output especially), so only changes that can affect the button's visibility are worth syncing. */
			const relevant = (records) => {
				for (let index = 0; index < records.length; index += 1) {
					const record = records[index];
					if (record.target === button || button.contains(record.target)) continue;
					if (button.parentNode === null || anchorNode === null) return true;
					const nodes = [...record.addedNodes, ...record.removedNodes];
					for (const node of nodes) {
						if (node === button || node.nodeType !== 1) continue;
						if (node === anchorNode) return true;
						if (typeof node.querySelector !== "function") continue;
						if (node.contains(anchorNode)) return true;
						if (node.querySelector('[data-row-key]') !== null) return true;
					}
				}
				return false;
			};
			let frame = 0;
			const schedule = () => {
				if (typeof requestAnimationFrame !== "function") {
					sync();
					return;
				}
				if (frame !== 0) return;
				frame = requestAnimationFrame(() => {
					frame = 0;
					sync();
				});
			};
			const observer = typeof MutationObserver === "function" ? new MutationObserver((records) => {
				if (relevant(records)) schedule();
			}) : null;
			if (observer !== null) observer.observe(document.body, { childList: true, subtree: true });
			if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", schedule);
			const unsubscribe = workspacesList !== void 0 && typeof workspacesList.subscribe === "function" ? workspacesList.subscribe(schedule) : null;
			/** Flipping the switch off/on must show/hide the button without waiting for the next list push. */
			const unsubscribeItems = subscribeItems(schedule);
			sync();
			return () => {
				if (observer !== null) observer.disconnect();
				if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", schedule);
				if (typeof unsubscribe === "function") unsubscribe();
				unsubscribeItems();
				if (frame !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
				button.remove();
			};
		}
		// #endregion

		// #region Delete confirmation dialog
		/** Confirmation before permanent deletion: the same skeleton as the official archive dialog, danger-colored confirm button, no checkbox. */
		function DeleteConfirmForm({ request, t }) {
			const bulk = request.mode === "all";
			const [busy, setBusy] = React.useState(false);
			const [error, setError] = React.useState(null);
			const [partial, setPartial] = React.useState(null);
			const close = () => {
				if (!busy) closeDeleteDialog();
			};
			/** Failure reason: reuse what the host reported, otherwise fall back to the "service is not ready" string. */
			const reasonOf = (message) => (message === "" ? t("delete.unavailable") : message);
			const confirm = () => {
				if (busy) return;
				setBusy(true);
				setError(null);
				setPartial(null);
				void (async () => {
					try {
						if (sessionMenuRemote === void 0 && pluginCtx !== void 0) await mountRemote(pluginCtx);
						if (sessionMenuRemote === void 0) throw new Error(t("delete.unavailable"));
						if (bulk) {
							const ids = request.sessionIds;
							const wasMainView = ids.includes(currentMainSessionId());
							const call = await callHost(() => sessionMenuRemote.deleteSessions(ids));
							const value = call.value;
							/* A protocol-layer failure (not connected / endpoint gone) yields no business result at all, so the whole batch counts as failed. */
							if (!call.ok) throw new Error(reasonOf(call.message));
							if (value === null || typeof value !== "object") throw new Error(t("delete.unavailable"));
							/* Only zero deletions count as a total failure (the host may have rejected the whole batch). */
							if (value.ok !== true && (value.deleted ?? 0) === 0) throw new Error(reasonOf(businessFailure(value, t)));
							for (const id of ids) setMarked(id, false);
							if (wasMainView) clearMainView();
							/* On partial failure stay in the dialog and report the counts, so the user knows which step did not work. */
							if ((value.failed ?? 0) > 0) {
								setPartial({ done: value.deleted ?? 0, failed: value.failed });
								return;
							}
							closeDeleteDialog();
							return;
						}
						const wasMainView = currentMainSessionId() === request.sessionId;
						const call = await callHost(() => sessionMenuRemote.deleteSession(request.sessionId));
						const value = call.value;
						if (!call.ok) throw new Error(reasonOf(call.message));
						if (value === null || typeof value !== "object" || value.ok !== true) throw new Error(reasonOf(businessFailure(value, t)));
						setMarked(request.sessionId, false);
						if (wasMainView) clearMainView();
						/* The parent session is gone either way; when a few sub-sessions survived, report the count. */
						if ((value.failed ?? 0) > 0) {
							setPartial({ done: 1, failed: value.failed });
							return;
						}
						closeDeleteDialog();
					} catch (reason) {
						setError(reason instanceof Error ? reason.message : String(reason));
					} finally {
						setBusy(false);
					}
				})();
			};
			return h(primitives.Modal, {
				open: true,
				onClose: close,
				closeLabel: t("close"),
				title: bulk ? t("delete.archivedTitle") : t("delete.title"),
				description: bulk ? t("delete.archivedDesc", { n: request.sessionIds.length }) : t("delete.desc"),
				footer: h(Fragment, null,
					h(primitives.Button, { variant: "outline", disabled: busy, onClick: close }, t("delete.cancel")),
					h(primitives.Button, { variant: "outline", disabled: busy, onClick: confirm },
						h("span", { className: "dsm-danger-label" }, bulk ? t("delete.archivedConfirm") : t("delete.confirm")))),
				children: [
					busy && h("div", { className: "dsm-status-text", role: "status", key: "busy" }, bulk ? t("delete.archivedPending") : t("delete.pending")),
					partial !== null && h("div", { className: "dsm-status-text", role: "status", key: "partial" },
						t(bulk ? "delete.archivedPartial" : "delete.partial", { done: partial.done, failed: partial.failed })),
					error !== null && h("div", { className: "dsm-error-text", role: "alert", key: "error" }, t("delete.failedWith", { message: error }))
				]
			});
		}

		/**
		 * Overlay notice for an open failure: mounted on `shell.overlay` rather than on the menu item that started the
		 * action — the menu closes as soon as it is clicked, and a notice mounted inside it would be unmounted with it.
		 */
		function OpenFailureToast() {
			const notice = React.useSyncExternalStore(subscribeOpenNotice, readOpenNotice, readOpenNotice);
			if (notice === null) return null;
			return h(primitives.Toast, {
				key: notice.seq,
				text: notice.text,
				icon: h(primitives.IconWarningOutlineRegular, {}),
				onDone: dismissOpenNotice
			});
		}

		/** Dialog host: mounted on shell.overlay, renders nothing while there is no request. */
		function SessionDeleteDialog({ t }) {
			const request = React.useSyncExternalStore(subscribeDelete, readDeleteRequest, readDeleteRequest);
			if (request === null) return null;
			return h(DeleteConfirmForm, { key: request.mode === "all" ? "all" : request.sessionId, request, t });
		}
		// #endregion

		// #region Project menu
		/*
		 * The project row (a workspace in the kernel's words) is drawn by the sidebar itself and exposes no slot, so
		 * the plugin cannot add rows to its ⋯ menu the way it adds session menu entries. Instead the trigger click is
		 * intercepted in the capture phase and this plugin opens its own menu; with the switch off nothing is
		 * intercepted and the kernel's two-row menu opens exactly as before.
		 *
		 * "Remove" is deliberately not "delete": it only drops the registration (`workspaces.delete`), which keeps the
		 * folder and every session log on disk. The kernel then lists those sessions under "未分组"/"Ungrouped", and
		 * registering the folder again brings them back. The metadata below is keyed by path (not by workspace id) for
		 * the same reason: removing and re-adding a project must not lose its pin or its extra folders.
		 *
		 * A kernel workspace has exactly one path (sessions attach to it by cwd equality), so "extra folders" are this
		 * plugin's own notes: they can be revealed, removed, or promoted to primary (which registers a new workspace
		 * for the password path and drops the old registration — never a path mutation the kernel does not offer).
		 */

		/** Storage key for the plugin's project metadata (pin order + extra folders), keyed by workspace path. */
		const PROJECT_KEY = "dsh.session-menu.projects.v1";
		/** Marker on a pinned project row. */
		const PROJECT_PIN_MARKER = "data-session-menu-project-pinned";
		/** Marker on the row whose menu is open, so it stays highlighted while the pointer is on the backdrop. */
		const PROJECT_OPEN_MARKER = "data-session-menu-project-menu";
		/** The pin glyph in front of a pinned project's title (drawn by the injected stylesheet). */
		const PROJECT_PIN_CLASS = "dsm-project-pin";
		/** The kernel's project row / its action cluster / the span holding the title. */
		const WORKSPACE_ROW_SELECTOR = '[data-row-key^="workspace:"]';
		const WORKSPACE_ACTIONS_SELECTOR = '[class*="rowActions"]';
		const WORKSPACE_TEXT_SELECTOR = '[class*="projectText"]';

		/**
		 * Whether two spellings name the same folder: exact first, then case-insensitively, because macOS and Windows
		 * both hand back whatever spelling the registration was made with.
		 *
		 * @param left - one path.
		 * @param right - the other path.
		 * @returns true when they name the same folder.
		 */
		function samePath(left, right) {
			if (left === right) return true;
			return typeof left === "string" && typeof right === "string" && left.toLowerCase() === right.toLowerCase();
		}

		/** An empty metadata store. */
		function emptyProjectStore() {
			return {
				pinned: [],
				folders: {}
			};
		}

		/**
		 * Read the project metadata. A damaged or partial record keeps every default instead of failing: one bad
		 * entry must never take the whole menu down.
		 *
		 * @returns `{ pinned, folders }`.
		 */
		function readStoredProjects() {
			const store = emptyProjectStore();
			try {
				const raw = globalThis.localStorage?.getItem(PROJECT_KEY);
				if (raw === null || raw === void 0) return store;
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object") return store;
				if (Array.isArray(parsed.pinned)) {
					for (const path of parsed.pinned) {
						if (typeof path !== "string" || path === "" || store.pinned.includes(path)) continue;
						store.pinned.push(path);
					}
				}
				const folders = parsed.folders;
				if (folders !== null && typeof folders === "object" && !Array.isArray(folders)) {
					for (const [path, list] of Object.entries(folders)) {
						if (path === "" || !Array.isArray(list)) continue;
						const clean = [];
						for (const entry of list) {
							if (typeof entry !== "string" || entry === "" || samePath(entry, path) || clean.some((known) => samePath(known, entry))) continue;
							clean.push(entry);
						}
						if (clean.length > 0) store.folders[path] = clean;
					}
				}
			} catch (_error) {
				return emptyProjectStore();
			}
			return store;
		}

		/** The metadata store; every change replaces the object so subscribers get a new snapshot. */
		let projectStore = readStoredProjects();

		/** Subscribers of the metadata store. */
		const projectListeners = new Set();

		function writeStoredProjects() {
			try {
				globalThis.localStorage?.setItem(PROJECT_KEY, JSON.stringify({
					version: 1,
					pinned: projectStore.pinned,
					folders: projectStore.folders
				}));
			} catch (_error) {
				/* Private mode: the change applies to this session and is only lost after a refresh. */
			}
		}

		function publishProjects() {
			for (const listener of [...projectListeners]) listener();
		}

		function subscribeProjects(listener) {
			projectListeners.add(listener);
			return () => {
				projectListeners.delete(listener);
			};
		}

		function readProjects() {
			return projectStore;
		}

		/**
		 * Position of a path in pin order.
		 *
		 * @param path - workspace path.
		 * @returns the index, or -1 when the project is not pinned.
		 */
		function pinnedIndex(path) {
			for (let index = 0; index < projectStore.pinned.length; index += 1) {
				if (samePath(projectStore.pinned[index], path)) return index;
			}
			return -1;
		}

		function isProjectPinned(path) {
			return pinnedIndex(path) !== -1;
		}

		/**
		 * Extra folders recorded for a project (never its primary one).
		 *
		 * @param path - workspace path.
		 * @returns the folder list.
		 */
		function projectFolders(path) {
			for (const [key, list] of Object.entries(projectStore.folders)) {
				if (samePath(key, path)) return list;
			}
			return [];
		}

		/**
		 * Replace one project's extra folders; an empty list drops the entry.
		 *
		 * @param path - workspace path.
		 * @param folders - the folder list.
		 */
		function setProjectFolders(path, folders) {
			const next = {};
			for (const [key, list] of Object.entries(projectStore.folders)) {
				if (!samePath(key, path)) next[key] = list;
			}
			if (folders.length > 0) next[path] = folders;
			projectStore = { pinned: projectStore.pinned, folders: next };
			writeStoredProjects();
			publishProjects();
		}

		/**
		 * Pin or unpin a project; pinning appends to the order, so the most recently pinned project goes first.
		 *
		 * @param path - workspace path.
		 * @param pinned - whether the project is pinned afterwards.
		 */
		function setProjectPinned(path, pinned) {
			const rest = projectStore.pinned.filter((entry) => !samePath(entry, path));
			projectStore = {
				pinned: pinned ? [...rest, path] : rest,
				folders: projectStore.folders
			};
			writeStoredProjects();
			publishProjects();
		}

		/** The workspace rows the kernel is currently showing (empty until the list model pushes its first snapshot). */
		function workspaceViews() {
			const snapshot = workspacesList?.getSnapshot?.();
			const items = snapshot?.items;
			if (!Array.isArray(items)) return [];
			return items.filter((item) => item !== null && typeof item === "object" && typeof item.workspaceId === "string");
		}

		/**
		 * One workspace by id.
		 *
		 * @param workspaceId - workspace id.
		 * @returns the row, or undefined when it is gone.
		 */
		function findWorkspace(workspaceId) {
			return workspaceViews().find((item) => item.workspaceId === workspaceId);
		}

		/**
		 * One workspace by its folder path.
		 *
		 * @param path - folder path.
		 * @returns the row, or undefined.
		 */
		function workspaceForPath(path) {
			return workspaceViews().find((item) => samePath(item.path, path));
		}

		/**
		 * Sessions the kernel accounts to one workspace, minus the archived ones (those are not listed under it).
		 *
		 * @param workspace - the workspace row.
		 * @returns the session ids.
		 */
		function projectSessions(workspace) {
			const ids = Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : [];
			const archived = archivedSnapshot();
			return ids.filter((id) => typeof id === "string" && id !== "" && !archived.has(id));
		}

		/**
		 * Bulk counterpart of `setMarked` for "全部标为已读".
		 *
		 * @param sessionIds - sessions to clear.
		 * @returns how many were unread before.
		 */
		function markManyRead(sessionIds) {
			const next = new Set(unreadIds);
			let cleared = 0;
			for (const id of sessionIds) if (next.delete(id)) cleared += 1;
			if (cleared === 0) return 0;
			unreadIds = next;
			writeStoredUnread();
			publishUnread();
			return cleared;
		}

		/** Open project menu request: `{ workspaceId, path, title, rect, seq }`; null when no menu is open. */
		let projectMenuRequest = null;

		/** Rising key for the open menu, so a new open remounts the panel and re-measures it. */
		let projectMenuSeq = 0;

		const projectMenuListeners = new Set();

		function subscribeProjectMenu(listener) {
			projectMenuListeners.add(listener);
			return () => {
				projectMenuListeners.delete(listener);
			};
		}

		function readProjectMenu() {
			return projectMenuRequest;
		}

		function publishProjectMenu() {
			for (const listener of [...projectMenuListeners]) listener();
		}

		/**
		 * Open the plugin's own project menu under the trigger.
		 *
		 * @param request - `{ workspaceId, path, title, rect }`; `rect` is a snapshot of the trigger's box.
		 */
		function openProjectMenu(request) {
			projectMenuSeq += 1;
			projectMenuRequest = { ...request, seq: projectMenuSeq };
			publishProjectMenu();
		}

		function closeProjectMenu() {
			if (projectMenuRequest === null) return;
			projectMenuRequest = null;
			publishProjectMenu();
		}

		/**
		 * Drop-down geometry: hangs from the trigger's left edge (the ⋯ button) so the panel opens downward from the
		 * dots instead of being pushed back under the project title by the narrow sidebar, flips above the trigger when
		 * there is no room below, and is always pulled back inside the viewport.
		 *
		 * @param anchor - snapshot of the trigger's box.
		 * @param size - measured panel size; null until measured.
		 * @returns `{ left, top }`.
		 */
		function projectMenuGeometry(anchor, size) {
			const margin = 8;
			const gap = 4;
			const viewportWidth = globalThis.innerWidth ?? 0;
			const viewportHeight = globalThis.innerHeight ?? 0;
			const width = size?.width ?? 210;
			const height = size?.height ?? 0;
			let left = anchor.left;
			if (viewportWidth > 0 && left + width > viewportWidth - margin) left = viewportWidth - margin - width;
			if (left < margin) left = margin;
			let top = anchor.bottom + gap;
			if (height > 0 && viewportHeight > 0 && top + height > viewportHeight - margin && anchor.top - gap - height >= margin) top = anchor.top - gap - height;
			return { left, top };
		}

		/**
		 * The shelf header's ⋯ menu: which order the pinned rows follow. The mode in effect carries the check mark.
		 *
		 * @param t - string function.
		 * @returns the entry list `{ key, label, icon, run }`.
		 */
		function shelfMenuEntries(t) {
			const entries = [{
				key: "recent",
				label: t("shelf.sortRecent"),
				run: () => setShelfSort("recent")
			}, {
				key: "manual",
				label: t("shelf.sortManual"),
				run: () => setShelfSort("manual")
			}];
			return entries.map((entry) => (entry.key === shelfState.sort
				? { ...entry, icon: h(primitives.IconCheckOutlineRegular) }
				: { ...entry, icon: h("span", { className: "dsm-project-menu-blank" }) }));
		}

		/**
		 * The rows of one project menu. Session counts are read live, so the labels under the pointer follow the list.
		 *
		 * @param request - the open request.
		 * @param t - string function.
		 * @param platform - host platform (`darwin` / `win32`), for the reveal label.
		 * @returns the entry list `{ key, label, icon, run, danger?, disabled?, separatorBefore? }`.
		 */
		function projectMenuEntries(request, t, platform) {
			if (request.kind === "shelf") return shelfMenuEntries(t);
			const workspace = findWorkspace(request.workspaceId);
			const path = typeof workspace?.path === "string" ? workspace.path : request.path;
			const title = typeof workspace?.title === "string" ? workspace.title : request.title;
			const sessions = projectSessions(workspace ?? { sessionIds: [] });
			const unread = sessions.filter((id) => unreadIds.has(id)).length;
			const pinned = isProjectPinned(path);
			return [{
				key: "pin",
				label: pinned ? t("project.unpin") : t("project.pin"),
				icon: h(pinned ? primitives.IconPinFillRegular : primitives.IconPinOutlineRegular),
				run: () => {
					setProjectPinned(path, !pinned);
				}
			}, {
				key: "edit",
				label: t("project.edit"),
				icon: h(primitives.IconEditOutlineRegular),
				run: () => openProjectEdit({
					workspaceId: request.workspaceId,
					path,
					title
				})
			}, {
				key: "reveal",
				label: t(REVEAL_LABEL_KEYS[platform] ?? "menu.reveal"),
				icon: h(primitives.IconBrowseOutlineRegular),
				run: () => {
					if (path !== "") void openPath(path, { t });
				}
			}, {
				key: "read",
				label: t("project.markAllRead"),
				icon: h(primitives.IconCheckOutlineRegular),
				separatorBefore: true,
				disabled: unread === 0,
				run: () => {
					markManyRead(sessions);
				}
			}, {
				key: "archive",
				label: t("project.archiveAll"),
				icon: h(primitives.IconArchiveOutlineRegular),
				disabled: sessions.length === 0,
				run: () => openProjectConfirm({
					kind: "archive",
					workspaceId: request.workspaceId,
					path,
					title,
					count: sessions.length
				})
			}, {
				key: "remove",
				label: t("project.remove"),
				icon: h(primitives.IconTrashOutlineRegular),
				separatorBefore: true,
				danger: true,
				run: () => openProjectConfirm({
					kind: "remove",
					workspaceId: request.workspaceId,
					path,
					title
				})
			}];
		}

		/** The project menu: a fixed panel under the trigger plus a transparent backdrop, so any outside click closes it. */
		function ProjectMenuPanel({ request, t }) {
			const platform = useHostPlatform();
			const [size, setSize] = React.useState(null);
			const panelRef = React.useRef(null);
			/* Pin state, unread counts and list pushes must all redraw the labels while the menu is open. */
			React.useSyncExternalStore(subscribeProjects, readProjects, readProjects);
			React.useSyncExternalStore(subscribeUnread, () => unreadIds, () => unreadIds);
			React.useSyncExternalStore(
				(listener) => (workspacesList === void 0 ? () => {} : workspacesList.subscribe(listener)),
				() => workspacesList?.getSnapshot?.(),
				() => void 0
			);
			React.useLayoutEffect(() => {
				const node = panelRef.current;
				if (node === null || node === void 0) return;
				const box = node.getBoundingClientRect();
				if (size === null || size.width !== box.width || size.height !== box.height) setSize({ width: box.width, height: box.height });
			});
			React.useEffect(() => {
				const onKeyDown = (event) => {
					if (event?.key !== "Escape") return;
					event.stopPropagation();
					closeProjectMenu();
				};
				const onShift = () => closeProjectMenu();
				const target = typeof document?.addEventListener === "function"
					? document
					: typeof window !== "undefined" && typeof window.addEventListener === "function" ? window : null;
				if (target !== null) target.addEventListener("keydown", onKeyDown, true);
				if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
					window.addEventListener("scroll", onShift, true);
					window.addEventListener("resize", onShift);
				}
				return () => {
					if (target !== null) target.removeEventListener("keydown", onKeyDown, true);
					if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
						window.removeEventListener("scroll", onShift, true);
						window.removeEventListener("resize", onShift);
					}
				};
			}, []);
			const geometry = projectMenuGeometry(request.rect, size);
			return h(Fragment, null, h("div", {
				className: "dsm-project-backdrop",
				key: "backdrop",
				onPointerDown: () => closeProjectMenu()
			}), h(primitives.MenuSurface, {
				className: "dsm-project-menu",
				key: "panel",
				ref: panelRef,
				role: "menu",
				style: { left: geometry.left, top: geometry.top }
			}, projectMenuEntries(request, t, platform).map((entry) => h(primitives.MenuItemButton, {
				key: entry.key,
				icon: entry.icon,
				danger: entry.danger === true,
				disabled: entry.disabled === true,
				separatorBefore: entry.separatorBefore === true,
				onSelect: entry.disabled === true ? void 0 : () => {
					closeProjectMenu();
					entry.run();
				}
			}, entry.label))));
		}

		/** Overlay host for the project menu: renders nothing while no menu is open. */
		function ProjectMenuHost({ t }) {
			const request = React.useSyncExternalStore(subscribeProjectMenu, readProjectMenu, readProjectMenu);
			if (request === null) return null;
			return h(ProjectMenuPanel, { key: request.seq, request, t });
		}

		/** Pending edit dialog: `{ workspaceId, path, title, name, folders, busy, error, confirming }`; null when closed. */
		let projectEditRequest = null;

		const projectEditListeners = new Set();

		function subscribeProjectEdit(listener) {
			projectEditListeners.add(listener);
			return () => {
				projectEditListeners.delete(listener);
			};
		}

		function readProjectEdit() {
			return projectEditRequest;
		}

		function publishProjectEdit() {
			for (const listener of [...projectEditListeners]) listener();
		}

		/**
		 * Patch the open edit dialog.
		 *
		 * @param patch - fields to merge.
		 */
		function updateProjectEdit(patch) {
			if (projectEditRequest === null) return;
			projectEditRequest = { ...projectEditRequest, ...patch };
			publishProjectEdit();
		}

		/**
		 * Open the edit dialog for one workspace.
		 *
		 * @param seed - `{ workspaceId, path, title }`.
		 */
		function openProjectEdit(seed) {
			const workspace = findWorkspace(seed.workspaceId);
			const path = typeof workspace?.path === "string" ? workspace.path : seed.path;
			const title = typeof workspace?.title === "string" ? workspace.title : seed.title;
			projectEditRequest = {
				workspaceId: seed.workspaceId,
				path,
				title,
				name: title,
				folders: [...projectFolders(path)],
				busy: false,
				error: null,
				confirming: null
			};
			publishProjectEdit();
		}

		function closeProjectEdit() {
			if (projectEditRequest === null) return;
			projectEditRequest = null;
			publishProjectEdit();
		}

		/**
		 * Failure reason of a thrown service error, as one line.
		 *
		 * @param reason - whatever was thrown.
		 * @returns the message.
		 */
		function projectErrorText(reason) {
			return reason instanceof Error ? reason.message : String(reason);
		}

		/**
		 * Save the edit dialog: rename when the name changed, then store the folder list. Nothing is written before
		 * the user presses save, so cancelling leaves the workspace untouched.
		 *
		 * @param t - string function.
		 */
		async function saveProjectEdit(t) {
			const request = projectEditRequest;
			if (request === null || request.busy) return;
			const name = request.name.trim();
			if (name === "") {
				updateProjectEdit({ error: t("project.nameRequired") });
				return;
			}
			updateProjectEdit({ busy: true, error: null });
			try {
				if (workspacesService === void 0) throw new Error(t("project.unavailable"));
				if (name !== request.title) await workspacesService.rename(request.workspaceId, name);
				setProjectFolders(request.path, request.folders);
				closeProjectEdit();
			} catch (reason) {
				updateProjectEdit({ busy: false, error: projectErrorText(reason) });
			}
		}

		/**
		 * Append a folder picked from the host's directory picker to the open dialog.
		 *
		 * @param t - string function.
		 */
		async function addProjectFolder(t) {
			const request = projectEditRequest;
			if (request === null || request.busy) return;
			let chosen = "";
			try {
				chosen = await pickDirectory(t);
			} catch (reason) {
				updateProjectEdit({ error: projectErrorText(reason) });
				return;
			}
			const current = projectEditRequest;
			if (current === null || typeof chosen !== "string" || chosen === "") return;
			if (samePath(chosen, current.path) || current.folders.some((entry) => samePath(entry, chosen))) {
				updateProjectEdit({ error: t("project.folderDuplicate") });
				return;
			}
			updateProjectEdit({ folders: [...current.folders, chosen], error: null });
		}

		/**
		 * Make one recorded folder the project's primary folder.
		 *
		 * The kernel has no path mutation: a workspace's path is what its sessions are matched against. So this
		 * registers a workspace for the new path, carries the metadata over (the old folder becomes an extra folder,
		 * the pin moves), renames the new registration to the project's own name, and only then drops the old one.
		 * Sessions recorded under the old path stay on disk and reappear under "未分组"/"Ungrouped".
		 *
		 * @param t - string function.
		 * @param path - the folder that becomes primary.
		 */
		async function switchProjectPrimary(t, path) {
			const request = projectEditRequest;
			if (request === null || request.busy) return;
			updateProjectEdit({ busy: true, error: null, confirming: null });
			try {
				if (workspacesService === void 0) throw new Error(t("project.unavailable"));
				const taken = workspaceForPath(path);
				/*
				 * An older folder that was renamed away can leave an empty duplicate registration behind; adopting it is
				 * harmless and keeps the project identity. Only a workspace that still owns sessions is a real conflict.
				 */
				if (taken !== void 0 && taken.workspaceId !== request.workspaceId && (taken.sessionIds ?? []).length > 0) {
					throw new Error(t("project.primaryTaken"));
				}
				const created = await workspacesService.create({ path });
				if (created === null || typeof created !== "object" || typeof created.workspaceId !== "string") throw new Error(t("project.unavailable"));
				const name = request.name.trim() === "" ? request.title : request.name.trim();
				if (created.workspaceId === request.workspaceId) {
					/* Same registration: a folder that resolves through a symlink can land on the project it already is. */
					closeProjectEdit();
					return;
				}
				if (created.workspaceId !== request.workspaceId) {
					/* The old registration still owns the project name; free it first or the kernel answers workspace/name-conflict. */
					const holder = workspaceViews().find((view) => view.workspaceId !== created.workspaceId && view.title === name);
					const freedTitle = holder === void 0 ? void 0 : holder.workspaceId;
					if (freedTitle !== void 0) await workspacesService.rename(freedTitle, `${name}${t("project.oldTitleSuffix")}`);
					try {
						if (name !== "" && name !== created.title) await workspacesService.rename(created.workspaceId, name);
					} catch (reason) {
						if (freedTitle !== void 0) await workspacesService.rename(freedTitle, name).catch(() => void 0);
						throw reason;
					}
					const extras = [request.path, ...request.folders].filter((entry) => !samePath(entry, path));
					setProjectFolders(path, extras);
					if (isProjectPinned(request.path)) {
						setProjectPinned(path, true);
						setProjectPinned(request.path, false);
					}
					setProjectFolders(request.path, []);
					await workspacesService.delete(request.workspaceId);
				}
				updateProjectEdit({
					workspaceId: created.workspaceId,
					path,
					title: name === "" ? created.title : name,
					name: name === "" ? created.title : name,
					folders: projectFolders(path),
					busy: false
				});
			} catch (reason) {
				updateProjectEdit({ busy: false, confirming: null, error: projectErrorText(reason) });
			}
		}

		/** Pending confirmation: `{ kind, workspaceId, path, title, count, busy, error }`; null when closed. */
		let projectConfirmRequest = null;

		const projectConfirmListeners = new Set();

		function subscribeProjectConfirm(listener) {
			projectConfirmListeners.add(listener);
			return () => {
				projectConfirmListeners.delete(listener);
			};
		}

		function readProjectConfirm() {
			return projectConfirmRequest;
		}

		function publishProjectConfirm() {
			for (const listener of [...projectConfirmListeners]) listener();
		}

		function updateProjectConfirm(patch) {
			if (projectConfirmRequest === null) return;
			projectConfirmRequest = { ...projectConfirmRequest, ...patch };
			publishProjectConfirm();
		}

		/**
		 * Open the confirmation for a destructive project action.
		 *
		 * @param request - `{ kind: "remove" | "archive", workspaceId, path, title, count? }`.
		 */
		function openProjectConfirm(request) {
			projectConfirmRequest = {
				count: 0,
				busy: false,
				error: null,
				...request
			};
			publishProjectConfirm();
		}

		function closeProjectConfirm() {
			if (projectConfirmRequest === null) return;
			projectConfirmRequest = null;
			publishProjectConfirm();
		}

		/**
		 * Run the confirmed action. Removing is one call; archiving walks the project's sessions one by one because
		 * the kernel archives a single session per request, and counts what it refused (a running session is
		 * stopped when `stopActivity` is set, which this menu promises to do).
		 *
		 * @param t - string function.
		 */
		async function confirmProjectAction(t) {
			const request = projectConfirmRequest;
			if (request === null || request.busy) return;
			updateProjectConfirm({ busy: true, error: null });
			try {
				if (workspacesService === void 0) throw new Error(t("project.unavailable"));
				if (request.kind === "remove") {
					await workspacesService.delete(request.workspaceId);
					closeProjectConfirm();
					return;
				}
				const workspace = findWorkspace(request.workspaceId);
				const sessions = projectSessions(workspace ?? { sessionIds: [] });
				let failed = 0;
				for (const sessionId of sessions) {
					try {
						await workspacesService.archiveSession(sessionId, { stopActivity: true });
					} catch (_error) {
						failed += 1;
					}
				}
				closeProjectConfirm();
				if (failed > 0) showOpenFailure(t("project.archiveFailed", { failed, total: sessions.length }));
			} catch (reason) {
				updateProjectConfirm({ busy: false, error: projectErrorText(reason) });
			}
		}

		/** One source-folder row: the primary folder carries the badge, every other folder can be promoted, revealed or dropped. */
		function ProjectFolderRow({ path, primary, busy, confirming, t }) {
			const parts = path.split(/[\\/]/).filter((part) => part !== "");
			const name = parts.length === 0 ? path : parts[parts.length - 1];
			const actions = [];
			if (confirming) {
				actions.push(h("span", { key: "ask", className: "dsm-project-confirm-text" }, t("project.primaryConfirm")));
				actions.push(h("button", {
					key: "yes",
					type: "button",
					className: "dsm-project-link",
					disabled: busy,
					onClick: () => void switchProjectPrimary(t, path)
				}, t("project.primaryConfirmAction")));
				actions.push(h("button", {
					key: "no",
					type: "button",
					className: "dsm-project-link",
					disabled: busy,
					onClick: () => updateProjectEdit({ confirming: null })
				}, t("project.cancel")));
			} else {
				if (primary) actions.push(h("span", { key: "badge", className: "dsm-project-badge" }, t("project.primary")));
				else actions.push(h("button", {
					key: "promote",
					type: "button",
					className: "dsm-project-link",
					disabled: busy,
					onClick: () => updateProjectEdit({ confirming: path })
				}, t("project.setPrimary")));
				actions.push(h("button", {
					key: "reveal",
					type: "button",
					className: "dsm-icon-button",
					"aria-label": t("project.revealFolder"),
					title: t("project.revealFolder"),
					disabled: busy,
					onClick: () => void openPath(path, { t })
				}, h(primitives.IconBrowseOutlineRegular, { size: 14 })));
				if (!primary) actions.push(h("button", {
					key: "drop",
					type: "button",
					className: "dsm-icon-button",
					"aria-label": t("project.removeFolder"),
					title: t("project.removeFolder"),
					disabled: busy,
					onClick: () => {
						const current = projectEditRequest;
						if (current === null) return;
						updateProjectEdit({
							folders: current.folders.filter((entry) => !samePath(entry, path)),
							confirming: null
						});
					}
				}, h(primitives.IconCloseFillRegular, { size: 12 })));
			}
			return h("div", {
				key: path,
				className: "dsm-project-folder",
				"data-primary": primary ? "true" : void 0
			}, h("span", { className: "dsm-project-folder-icon", "aria-hidden": "true" }, h(primitives.IconFolderOpenRegular, {
				size: 14
			})), h("span", {
				className: "dsm-project-folder-text"
			}, h("span", { className: "dsm-project-folder-name" }, name), h("span", {
				className: "dsm-project-folder-path",
				title: path
			}, path)), h("span", { className: "dsm-project-folder-actions" }, actions));
		}

		/** The edit dialog body. */
		function ProjectEditForm({ request, t }) {
			const busy = request.busy;
			const canSave = !busy && request.name.trim() !== "";
			const close = () => {
				if (!busy) closeProjectEdit();
			};
			const rows = [h(ProjectFolderRow, {
				key: `primary:${request.path}`,
				path: request.path,
				primary: true,
				busy,
				confirming: false,
				t
			})];
			for (const folder of request.folders) {
				rows.push(h(ProjectFolderRow, {
					key: `folder:${folder}`,
					path: folder,
					primary: false,
					busy,
					confirming: request.confirming === folder,
					t
				}));
			}
			rows.push(h("button", {
				key: "add",
				type: "button",
				className: "dsm-project-add",
				disabled: busy,
				onClick: () => void addProjectFolder(t)
			}, h(primitives.IconPlusOutlineRegular, { size: 14 }), h("span", null, t("project.addFolder"))));
			return h(primitives.Modal, {
				open: true,
				onClose: close,
				closeLabel: t("close"),
				title: t("project.editTitle"),
				description: t("project.editDesc"),
				className: "dsm-project-modal",
				footer: h(Fragment, null, h(primitives.Button, {
					variant: "outline",
					disabled: busy,
					onClick: close
				}, t("project.cancel")), h(primitives.Button, {
					variant: "outline",
					disabled: !canSave,
					onClick: () => void saveProjectEdit(t)
				}, busy ? t("project.saving") : t("project.save"))),
				children: [h("label", {
					className: "dsm-project-field",
					key: "name"
				}, h("span", { className: "dsm-project-label" }, t("project.name")), h("input", {
					className: "dsm-project-input",
					value: request.name,
					maxLength: 120,
					spellCheck: false,
					disabled: busy,
					"aria-label": t("project.name"),
					onChange: (event) => updateProjectEdit({ name: event.target.value })
				})), h("div", {
					className: "dsm-project-field",
					key: "folders"
				}, h("span", { className: "dsm-project-label" }, t("project.folders")), h("div", {
					className: "dsm-project-folder-list"
				}, rows)), h("div", {
					className: "dsm-project-hint",
					key: "hint"
				}, t("project.folderHint")), request.error !== null && h("div", {
					className: "dsm-error-text",
					role: "alert",
					key: "error"
				}, t("project.failedWith", { message: request.error }))]
			});
		}

		/** Overlay host for the edit dialog: renders nothing while no dialog is open. */
		function ProjectEditDialog({ t }) {
			const request = React.useSyncExternalStore(subscribeProjectEdit, readProjectEdit, readProjectEdit);
			if (request === null) return null;
			return h(ProjectEditForm, { key: request.workspaceId, request, t });
		}

		/** Confirmation body for "remove project" and "archive all". */
		function ProjectConfirmForm({ request, t }) {
			const busy = request.busy;
			const remove = request.kind === "remove";
			const close = () => {
				if (!busy) closeProjectConfirm();
			};
			return h(primitives.Modal, {
				open: true,
				onClose: close,
				closeLabel: t("close"),
				title: remove ? t("project.removeTitle") : t("project.archiveTitle"),
				description: remove ? t("project.removeDesc", { name: request.title }) : t("project.archiveDesc", {
					name: request.title,
					n: request.count
				}),
				footer: h(Fragment, null, h(primitives.Button, {
					variant: "outline",
					disabled: busy,
					onClick: close
				}, t("project.cancel")), h(primitives.Button, {
					variant: "outline",
					disabled: busy,
					onClick: () => void confirmProjectAction(t)
				}, remove ? h("span", { className: "dsm-danger-label" }, t("project.removeConfirm")) : t("project.archiveConfirm"))),
				children: [busy && h("div", {
					className: "dsm-status-text",
					role: "status",
					key: "busy"
				}, t("project.busy")), request.error !== null && h("div", {
					className: "dsm-error-text",
					role: "alert",
					key: "error"
				}, t("project.failedWith", { message: request.error }))]
			});
		}

		/** Overlay host for the confirmation: renders nothing while no confirmation is open. */
		function ProjectConfirmDialog({ t }) {
			const request = React.useSyncExternalStore(subscribeProjectConfirm, readProjectConfirm, readProjectConfirm);
			if (request === null) return null;
			return h(ProjectConfirmForm, { key: `${request.kind}:${request.workspaceId}`, request, t });
		}

		/**
		 * Wire the project row's ⋯ button, the pin glyph and the metadata-driven order.
		 *
		 * The click is handled in the capture phase on `document.body`: React's delegated listener sits on a
		 * descendant of the body, so stopping the event here keeps the kernel's own menu closed. With the switch off
		 * the handler returns immediately and the kernel menu opens as usual — the feature never replaces the row.
		 *
		 * @param ctx - the client plugin context.
		 * @returns the cleanup function.
		 */
		function installProjectMenu(ctx) {
			const body = typeof document === "undefined" ? null : document?.body ?? null;
			if (body === null || typeof body.addEventListener !== "function") return () => {};

			/**
			 * The workspace row and its menu trigger, when the click landed on that one button.
			 *
			 * @param event - the click.
			 * @returns `{ row, button }`, or null.
			 */
			const triggerOf = (event) => {
				const target = event?.target;
				if (target === null || target === void 0 || typeof target !== "object") return null;
				const element = typeof target.closest === "function" ? target : target.parentElement;
				if (element === null || element === void 0 || typeof element.closest !== "function") return null;
				const button = element.closest("button");
				if (button === null || typeof button !== "object") return null;
				const row = button.closest(WORKSPACE_ROW_SELECTOR);
				if (row === null || typeof row !== "object" || typeof row.querySelector !== "function") return null;
				const actions = row.querySelector(WORKSPACE_ACTIONS_SELECTOR);
				if (actions === null || typeof actions.querySelector !== "function") return null;
				const trigger = actions.querySelector("button");
				if (trigger === null) return null;
				if (trigger !== button && !(typeof trigger.contains === "function" && trigger.contains(button))) return null;
				return { row, button };
			};

			const onClick = (event) => {
				if (itemSettings.projectMenu === false) return;
				const hit = triggerOf(event);
				if (hit === null) return;
				const key = typeof hit.row.getAttribute === "function" ? hit.row.getAttribute("data-row-key") ?? "" : "";
				const workspaceId = key.slice("workspace:".length);
				if (workspaceId === "") return;
				const workspace = findWorkspace(workspaceId);
				if (workspace === void 0) return;
				if (typeof event.preventDefault === "function") event.preventDefault();
				if (typeof event.stopPropagation === "function") event.stopPropagation();
				const box = typeof hit.button.getBoundingClientRect === "function" ? hit.button.getBoundingClientRect() : null;
				/* The ⋯ only has a box while the row is hovered; for keyboard or scripted activation fall back to the row so the panel still lands on the right side. */
				const anchorBox = box !== null && (box.width > 0 || box.height > 0) ? box
					: (typeof hit.row.getBoundingClientRect === "function" ? hit.row.getBoundingClientRect() : null);
				openProjectMenu({
					workspaceId,
					path: typeof workspace.path === "string" ? workspace.path : "",
					title: typeof workspace.title === "string" ? workspace.title : "",
					rect: anchorBox === null ? { top: 0, right: 0, bottom: 0, left: 0 } : {
						top: anchorBox.top,
						right: anchorBox.right,
						bottom: anchorBox.bottom,
						left: anchorBox.left
					}
				});
			};

			/**
			 * Redraw the decorations: the pin glyph for pinned projects and the open-menu highlight. Idempotent — the
			 * observer fires for its own insertion, so a second run must change nothing and settle.
			 */
			const sync = () => {
				const enabled = itemSettings.projectMenu !== false;
				const rows = typeof document.querySelectorAll === "function" ? document.querySelectorAll(WORKSPACE_ROW_SELECTOR) : [];
				for (const row of rows) {
					if (row === null || typeof row !== "object") continue;
					const key = typeof row.getAttribute === "function" ? row.getAttribute("data-row-key") ?? "" : "";
					const workspaceId = key.slice("workspace:".length);
					const workspace = enabled && workspaceId !== "" ? findWorkspace(workspaceId) : void 0;
					const pinned = workspace !== void 0 && isProjectPinned(typeof workspace.path === "string" ? workspace.path : "");
					const holder = pinned && typeof row.querySelector === "function" ? row.querySelector(WORKSPACE_TEXT_SELECTOR) : null;
					const marker = typeof row.querySelector === "function" ? row.querySelector(`.${PROJECT_PIN_CLASS}`) : null;
					if (holder === null) {
						if (marker !== null && typeof marker.remove === "function") marker.remove();
					} else if (marker === null && typeof document.createElement === "function") {
						const glyph = document.createElement("span");
						glyph.className = PROJECT_PIN_CLASS;
						glyph.setAttribute("aria-hidden", "true");
						if (typeof holder.insertBefore === "function" && holder.firstChild !== null && holder.firstChild !== void 0) holder.insertBefore(glyph, holder.firstChild);
						else if (typeof holder.appendChild === "function") holder.appendChild(glyph);
					}
					if (pinned) {
						if (typeof row.setAttribute === "function") row.setAttribute(PROJECT_PIN_MARKER, "true");
					} else if (typeof row.getAttribute === "function" && row.getAttribute(PROJECT_PIN_MARKER) !== null && typeof row.removeAttribute === "function") {
						row.removeAttribute(PROJECT_PIN_MARKER);
					}
					const open = projectMenuRequest !== null && projectMenuRequest.workspaceId === workspaceId;
					if (open) {
						if (typeof row.setAttribute === "function") row.setAttribute(PROJECT_OPEN_MARKER, "true");
					} else if (typeof row.getAttribute === "function" && typeof row.removeAttribute === "function" && row.getAttribute(PROJECT_OPEN_MARKER) !== null) {
						row.removeAttribute(PROJECT_OPEN_MARKER);
					}
				}
			};

			let frame = 0;
			const schedule = () => {
				if (frame !== 0) return;
				if (typeof requestAnimationFrame !== "function") {
					sync();
					return;
				}
				frame = requestAnimationFrame(() => {
					frame = 0;
					sync();
				});
			};

			body.addEventListener("click", onClick, true);
			const observer = typeof MutationObserver === "function" ? new MutationObserver(() => schedule()) : null;
			if (observer !== null) observer.observe(body, { childList: true, subtree: true });
			const unsubscribes = [subscribeProjects(schedule), subscribeItems(schedule), subscribeProjectMenu(schedule)];
			if (workspacesList !== void 0 && typeof workspacesList.subscribe === "function") unsubscribes.push(workspacesList.subscribe(schedule));
			if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", schedule);
			sync();
			return () => {
				body.removeEventListener("click", onClick, true);
				if (observer !== null) observer.disconnect();
				for (const unsubscribe of unsubscribes) unsubscribe();
				if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", schedule);
				if (frame !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
				closeProjectMenu();
				closeProjectEdit();
				closeProjectConfirm();
				/* Drop the decorations so an unloaded plugin leaves the row exactly as the kernel drew it. */
				if (typeof document.querySelectorAll === "function") {
					for (const row of document.querySelectorAll(WORKSPACE_ROW_SELECTOR)) {
						if (row === null || typeof row !== "object") continue;
						const marker = typeof row.querySelector === "function" ? row.querySelector(`.${PROJECT_PIN_CLASS}`) : null;
						if (marker !== null && typeof marker.remove === "function") marker.remove();
						if (typeof row.removeAttribute === "function") {
							row.removeAttribute(PROJECT_PIN_MARKER);
							row.removeAttribute(PROJECT_OPEN_MARKER);
						}
					}
				}
			};
		}
		// #endregion

		// #region Pinned shelf
		/**
		 * The pinned shelf is the "置顶" region the plugin draws above the kernel's workspaces section: pinned
		 * projects (with their conversations) and individually pinned Sessions live there, and their copies in the
		 * kernel tree are hidden. `slots.inject` offers no seat above `sidebar.workspaces`, so the region is DOM
		 * injected before the kernel's section header, the same way the header button is.
		 */

		/** Storage key for the shelf's own UI state (section collapse, per-project expansion, workspaces fold). */
		const SHELF_KEY = "dsh.session-menu.shelf.v1";

		/** Marker on the shelf node this plugin inserts above the kernel's workspaces header. */
		const SHELF_MARKER = "data-session-menu-shelf";

		/** Marker on the fold button this plugin inserts into the kernel's section header (the 工作区 fold). */
		const SECTION_FOLD_MARKER = "data-session-menu-section-fold";

		/** Marker on workspace groups / Session rows hidden because the shelf already shows them. */
		const SHELF_HIDDEN_MARKER = "data-session-menu-shelf-hidden";

		/** Class prefix of the shelf's own elements. */
		const SHELF_PREFIX = "dsm-shelf";

		/** The shell's live Session status source (`uiSession.sessionStatus`); null until the installer runs. */
		let shelfStatuses = null;

		/** Empty shelf state; also the fallback for unreadable storage. */
		function emptyShelfState() {
			return {
				collapsed: false,
				workspacesCollapsed: false,
				sort: "manual",
				expanded: {}
			};
		}

		/**
		 * Read the shelf state from storage, dropping anything that is not the expected shape.
		 *
		 * @returns `{ collapsed, workspacesCollapsed, expanded }`.
		 */
		function readStoredShelf() {
			const fallback = emptyShelfState();
			try {
				const raw = globalThis.localStorage?.getItem(SHELF_KEY);
				if (typeof raw !== "string" || raw === "") return fallback;
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object") return fallback;
				const expanded = {};
				const source = parsed.expanded;
				if (source !== null && typeof source === "object") {
					for (const [path, open] of Object.entries(source)) {
						if (typeof path === "string" && path !== "" && typeof open === "boolean") expanded[path] = open;
					}
				}
				return {
					collapsed: parsed.collapsed === true,
					workspacesCollapsed: parsed.workspacesCollapsed === true,
					sort: parsed.sort === "recent" ? "recent" : "manual",
					expanded
				};
			} catch {
				return fallback;
			}
		}

		/** Current shelf state. */
		let shelfState = readStoredShelf();

		/** Shelf subscribers. */
		const shelfListeners = new Set();

		/** Persist the shelf state, ignoring private-mode storage failures. */
		function writeStoredShelf() {
			try {
				globalThis.localStorage?.setItem(SHELF_KEY, JSON.stringify({ version: 1, ...shelfState }));
			} catch {
				/* private mode: the shelf still works for this page session */
			}
		}

		/** Notify every shelf subscriber. */
		function publishShelf() {
			for (const listener of [...shelfListeners]) listener();
		}

		/**
		 * Subscribe to shelf-state changes.
		 *
		 * @param listener - called after every change.
		 * @returns unsubscribe.
		 */
		function subscribeShelf(listener) {
			shelfListeners.add(listener);
			return () => shelfListeners.delete(listener);
		}

		/**
		 * Replace shelf state with one patch and publish it.
		 *
		 * @param patch - partial state.
		 */
		function updateShelf(patch) {
			shelfState = { ...shelfState, ...patch };
			writeStoredShelf();
			publishShelf();
		}

		/**
		 * Fold or unfold the whole shelf.
		 *
		 * @param collapsed - true when the rows should be hidden.
		 */
		function setShelfCollapsed(collapsed) {
			if (shelfState.collapsed !== collapsed) updateShelf({ collapsed });
		}

		/**
		 * Order the shelf by the kernel's pin order ("manual") or by last activity ("recent").
		 *
		 * @param sort - `"manual"` or `"recent"`.
		 */
		function setShelfSort(sort) {
			const next = sort === "recent" ? "recent" : "manual";
			if (shelfState.sort !== next) updateShelf({ sort: next });
		}

		/**
		 * Fold or unfold the kernel's workspaces section (the plugin's own header fold, not the kernel's).
		 *
		 * @param collapsed - true when the tree should be hidden.
		 */
		function setWorkspacesCollapsed(collapsed) {
			if (shelfState.workspacesCollapsed !== collapsed) updateShelf({ workspacesCollapsed: collapsed });
		}

		/**
		 * Whether one pinned project's conversations are shown in the shelf.
		 *
		 * @param path - project folder.
		 * @returns true unless the user folded it.
		 */
		function isShelfProjectOpen(path) {
			return shelfState.expanded[path] !== false;
		}

		/**
		 * Fold or unfold one pinned project in the shelf.
		 *
		 * @param path - project folder.
		 * @param open - true to show its conversations.
		 */
		function setShelfProjectOpen(path, open) {
			updateShelf({ expanded: { ...shelfState.expanded, [path]: open } });
		}

		/**
		 * Last path segment, for a project the kernel has not named yet.
		 *
		 * @param path - folder path.
		 * @returns the folder name.
		 */
		function shelfFolderName(path) {
			const parts = String(path).split(/[\\/]/).filter((part) => part !== "");
			return parts.length > 0 ? parts[parts.length - 1] : String(path);
		}

		/**
		 * Last-activity stamp of a workspace or session row; 0 when the row carries none, so unknown rows sink to
		 * the bottom of "recently updated" instead of jumping in front of known ones.
		 *
		 * @param row - workspace row or session row.
		 * @returns the stamp.
		 */
		function shelfRecency(row) {
			const stamp = Number(row?.updatedAt);
			return Number.isFinite(stamp) ? stamp : 0;
		}

		/**
		 * Pinned projects that still have a workspace row: in pin order, or newest activity first.
		 *
		 * @returns workspace rows.
		 */
		function shelfProjects() {
			const out = [];
			for (const path of projectStore.pinned) {
				const view = workspaceViews().find((item) => samePath(item.path, path));
				if (view !== void 0) out.push(view);
			}
			if (shelfState.sort === "recent") out.sort((left, right) => shelfRecency(right) - shelfRecency(left));
			return out;
		}

		/**
		 * The Conversations a workspace accounts for, minus archived ones, subagents and blank drafts.
		 *
		 * @param view - workspace row.
		 * @returns Session rows.
		 */
		function shelfSessionsFor(view) {
			const archived = archivedSnapshot();
			const byId = sessionsList?.getSnapshot()?.byId ?? {};
			const out = [];
			const ids = Array.isArray(view?.sessionIds) ? view.sessionIds : [];
			const members = ids.length > 0 ? ids : [...shelfRemoteRows.values()].filter((row) => samePath(row.cwd, view?.path)).sort((left, right) => Number(right.updatedAt) - Number(left.updatedAt)).map((row) => row.id);
			for (const id of members) {
				const row = byId[id] ?? shelfRemoteRows.get(id);
				if (row === void 0 || archived.has(id) || row.origin === "subagent" || row.blank === true) continue;
				out.push(row);
			}
			return out;
		}

		/**
		 * Sessions pinned on their own (the kernel's own Session pin), excluding ones already under a pinned project.
		 *
		 * @param claimed - ids shown under a pinned project.
		 * @returns Session rows in pin order, or newest activity first.
		 */
		function shelfLooseSessions(claimed) {
			const snapshot = workspacesList?.getSnapshot();
			const ids = Array.isArray(snapshot?.pinnedSessionIds) ? snapshot.pinnedSessionIds : [];
			const archived = archivedSnapshot();
			const byId = sessionsList?.getSnapshot()?.byId ?? {};
			const out = [];
			for (const id of ids) {
				if (claimed.has(id)) continue;
				const row = byId[id];
				if (row === void 0 || archived.has(id) || row.origin === "subagent" || row.blank === true) continue;
				out.push(row);
			}
			if (shelfState.sort === "recent") out.sort((left, right) => shelfRecency(right) - shelfRecency(left));
			return out;
		}

		/**
		 * One Session's label: its title, its display title, or the localized placeholder.
		 *
		 * @param row - Session row.
		 * @param t - translator.
		 * @returns the label.
		 */
		/**
		 * Compact "when did this run last change" label, the same rhythm the kernel uses on rows.
		 *
		 * @param updatedAt - epoch milliseconds or ISO timestamp.
		 * @param t - translator.
		 * @returns the label, or an empty string for a row without a timestamp.
		 */
		function shelfTimeLabel(updatedAt, t) {
			const then = typeof updatedAt === "number" ? updatedAt : Date.parse(String(updatedAt ?? ""));
			if (!Number.isFinite(then)) return "";
			const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
			if (minutes < 1) return t("shelf.now");
			if (minutes < 60) return t("shelf.minutes", { n: minutes });
			const hours = Math.round(minutes / 60);
			if (hours < 24) return t("shelf.hours", { n: hours });
			return t("shelf.days", { n: Math.round(hours / 24) });
		}

		function shelfSessionLabel(row, t) {
			const title = typeof row?.title === "string" ? row.title.trim() : "";
			if (title !== "") return title;
			const display = typeof row?.displayTitle === "string" ? row.displayTitle.trim() : "";
			return display !== "" ? display : t("shelf.untitled");
		}

		/**
		 * Open one Session from the shelf: the kernel's navigation service when present, otherwise the hidden row
		 * the kernel rendered for it (clicking it runs the same handler).
		 *
		 * @param sessionId - Session to open.
		 */
		function openShelfSession(sessionId) {
			const service = pluginCtx?.get?.("uiWorkspace");
			if (service !== void 0 && typeof service.openSession === "function") {
				service.openSession(sessionId);
				return;
			}
			const row = globalThis.document?.querySelector?.(`[data-row-key="session:${sessionId}"]`);
			if (row !== void 0 && row !== null && typeof row.click === "function") row.click();
		}

		/**
		 * Element factory for the shelf.
		 *
		 * @param tag - element name.
		 * @param className - class list.
		 * @param text - optional text content.
		 * @returns the element.
		 */
		function shelfElement(tag, className, text) {
			const node = document.createElement(tag);
			node.className = className;
			if (text !== void 0) node.textContent = text;
			return node;
		}

		/**
		 * One Conversation row in the shelf.
		 *
		 * @param row - Session row.
		 * @param loose - true when it is pinned on its own (the row carries the unpin action).
		 * @param t - translator.
		 * @returns the button.
		 */
		/**
		 * A shelf row's leading status, mirroring the shell's own cell: pending interaction, live work, a finished
		 * run, then this plugin's unread / failed marks. Returns "" when the row shows nothing.
		 */
		function shelfStatusState(row) {
			if (row === void 0 || row === null) return "";
			/* The shell keeps live facts (running, pending interaction, completion reminder) in its own status
			 * source; the session list summaries only refresh with the list, so a run would go unnoticed. */
			const live = shelfStatuses === null ? void 0 : shelfStatuses.getSnapshot?.().get(row.id);
			const pending = live === void 0 ? row.pendingInteraction : live.pendingInteraction;
			const running = live === void 0 ? row.running : live.running;
			const completed = live === void 0 ? row.completed : live.completionUnread === true || row.completed === true;
			const dots = readItems().statusDots !== false;
			if (pending !== void 0 && pending !== null) return "warning";
			if (running === true) return "ongoing";
			if (completed === true) return "done";
			/* A failed run keeps its red mark only while the row shows nothing else — the shell's own dot wins. */
			const status = row.projectionValues === void 0 ? void 0 : row.projectionValues.sessionMenuStatus;
			const phase = typeof status?.phase === "string" ? status.phase : "";
			if (dots && phase === "error") return "error";
			if (dots && unreadIds.has(row.id)) return "unread";
			return "";
		}

		/** SVG nodes need their own namespace; the fake DOM in the tests only knows createElement. */
		function shelfSvgElement(tag) {
			const doc = globalThis.document;
			if (typeof doc?.createElementNS === "function") return doc.createElementNS("http://www.w3.org/2000/svg", tag);
			return shelfElement(tag);
		}

		function buildShelfStatus(row, t) {
			const cell = shelfElement("span", `${SHELF_PREFIX}-status`);
			const state = shelfStatusState(row);
			if (state === "") return cell;
			const label = state === "ongoing" ? t("shelf.running")
				: state === "warning" ? t("shelf.waiting")
					: state === "done" ? t("shelf.done")
						: state === "error" ? t("status.error")
							: t("status.unread");
			cell.setAttribute("title", label);
			cell.setAttribute("role", "img");
			cell.setAttribute("aria-label", label);
			if (state === "ongoing") {
				const svg = shelfSvgElement("svg");
				svg.setAttribute("class", `${SHELF_PREFIX}-spinner`);
				svg.setAttribute("width", "14");
				svg.setAttribute("height", "14");
				svg.setAttribute("viewBox", "0 0 24 24");
				svg.setAttribute("aria-hidden", "true");
				const motion = shelfSvgElement("g");
				motion.setAttribute("class", `${SHELF_PREFIX}-spinner-motion`);
				for (const part of ["track", "arc"]) {
					const circle = shelfSvgElement("circle");
					circle.setAttribute("class", `${SHELF_PREFIX}-spinner-${part}`);
					circle.setAttribute("cx", "12");
					circle.setAttribute("cy", "12");
					circle.setAttribute("r", "9.5");
					motion.appendChild(circle);
				}
				svg.appendChild(motion);
				cell.appendChild(svg);
				return cell;
			}
			const dot = shelfElement("span", `${SHELF_PREFIX}-dot`);
			dot.setAttribute("data-state", state === "unread" ? "idle" : state);
			if (state === "unread") dot.setAttribute("data-tone", "unread");
			dot.setAttribute("aria-hidden", "true");
			cell.appendChild(dot);
			return cell;
		}

		/**
		 * Class names of the kernel's own sidebar rows, read off the live tree.
		 *
		 * The kernel ships CSS modules with hashed prefixes (`JoiKIa_projectRow`), so borrowing the classes at
		 * runtime is the only way to inherit its exact height, padding, hover background, folder/chevron swap and
		 * row-action reveal. Returns null before the sidebar has rendered a project row (tests, first paint), and
		 * the callers then fall back to this plugin's own markup.
		 *
		 * @returns `{ row, folderSlot, chevronSlot, text, title, actions, iconButton, label, session }` or null.
		 */
		function shelfNativeParts() {
			if (typeof document === "undefined" || typeof document.querySelector !== "function") return null;
			const project = document.querySelector('[data-row-key^="workspace:"]');
			if (project === null || project === void 0 || typeof project.className !== "string") return null;
			const children = [...(project.children ?? [])];
			const pick = (suffix) => {
				const pattern = new RegExp(`(^|\\s)\\S*_${suffix}(\\s|$)`);
				return children.find((child) => typeof child.className === "string" && pattern.test(child.className)) ?? null;
			};
			const folderSlot = pick("folder");
			const chevronSlot = pick("chevron");
			const text = pick("projectText");
			const actions = pick("rowActions");
			if (folderSlot === null || chevronSlot === null || text === null || actions === null) return null;
			const header = typeof document.querySelector === "function" ? document.querySelector('[class*="sectionHeader"]') : null;
			const label = header !== null && typeof header.querySelector === "function" ? header.querySelector('[class*="sectionLabel"]') : null;
			const session = typeof document.querySelector === "function" ? document.querySelector('[data-row-key^="session:"]') : null;
			let sessionParts = null;
			if (session !== null && session !== void 0 && typeof session.className === "string") {
				const kids = [...(session.children ?? [])];
				const rowName = session.className.split(/\s+/).find((name) => /_sessionRow$/.test(name)) ?? null;
				const rest = kids.find((child) => typeof child.className === "string" && /_rowResting(\s|$)/.test(child.className)) ?? null;
				const restKids = [...(rest?.children ?? [])];
				const time = restKids.find((child) => typeof child.className === "string" && /_time(\s|$)/.test(child.className)) ?? null;
				sessionParts = {
					row: rowName,
					slot: kids[0]?.className ?? null,
					title: kids[1]?.className ?? null,
					rest: rest?.className ?? null,
					time: time?.className ?? null,
					actions: kids[3]?.className ?? null,
					iconButton: kids[3]?.children?.[0]?.className ?? null
				};
				if (sessionParts.row === null) sessionParts = null;
			}
			return {
				row: project.className,
				folderSlot: folderSlot.className,
				chevronSlot: chevronSlot.className,
				text: text.className,
				title: [...(text.children ?? [])].find((child) => typeof child.className === "string" && /_title$/.test(child.className))?.className ?? null,
				actions: actions.className,
				iconButton: actions.children?.[0]?.className ?? null,
				label: label?.className ?? null,
				session: sessionParts
			};
		}

		/**
		 * One sprite icon, the way the kernel draws them.
		 *
		 * @param size - width and height in px.
		 * @param id - symbol id in the shell's sprite sheet.
		 * @returns the `<svg>` element.
		 */
		function shelfIcon(size, id) {
			const svg = shelfSvgElement("svg");
			svg.setAttribute("width", String(size));
			svg.setAttribute("height", String(size));
			svg.setAttribute("data-icon", id);
			svg.setAttribute("aria-hidden", "true");
			const use = shelfSvgElement("use");
			use.setAttribute("href", `#${id}`);
			svg.appendChild(use);
			return svg;
		}

		/**
		 * The dashed sub-header under the 工作区 header: 置顶 (foldable) and, after the pinned rows, 项目.
		 *
		 * @param label - already-translated text.
		 * @param fold - when non-null, the header is a fold button and this is its click handler.
		 * @param open - whether the group is unfolded.
		 * @param parts - kernel class names (may be null).
		 * @returns the sub-header row.
		 */
		function buildShelfGroupHead(label, fold, open, parts) {
			const row = shelfElement("div", `${SHELF_PREFIX}-grouphead`);
			const holder = fold === null ? shelfElement("div", `${SHELF_PREFIX}-groupfold`) : shelfElement("button", `${SHELF_PREFIX}-groupfold`);
			if (fold !== null) {
				holder.setAttribute("type", "button");
				holder.setAttribute("aria-expanded", open ? "true" : "false");
				holder.addEventListener("click", fold);
				const caret = shelfIcon(14, "dsw-icon-triangle-right-fill-regular");
				if (open) caret.style.transform = "rotate(90deg)";
				holder.appendChild(caret);
			}
			holder.appendChild(shelfElement("span", `${SHELF_PREFIX}-grouplabel`, label));
			row.appendChild(holder);
			return row;
		}

		/**
		 * A pinned project drawn with the kernel's own row markup: folder slot, chevron slot, title, hover actions.
		 *
		 * @param view - workspace row.
		 * @param label - project name.
		 * @param open - whether its Conversations are unfolded in the shelf.
		 * @param t - translator.
		 * @param parts - kernel class names.
		 * @returns the row element.
		 */
		function buildNativeShelfProject(view, label, open, t, parts) {
			const holder = shelfElement("div", parts.row);
			holder.setAttribute("role", "treeitem");
			holder.setAttribute("aria-expanded", open ? "true" : "false");
			holder.setAttribute("tabindex", "0");
			holder.setAttribute("title", view.path);
			holder.setAttribute("data-session-menu-project", view.path);
			const folderSlot = shelfElement("span", parts.folderSlot);
			const folder = shelfIcon(16, open ? "dsw-icon-folder-open-regular" : "dsw-icon-folder-close-regular");
			if (open) folder.style.color = "var(--dsw-alias-state-business-primary)";
			folderSlot.appendChild(folder);
			holder.appendChild(folderSlot);
			const chevronSlot = shelfElement("span", parts.chevronSlot);
			const arrow = shelfIcon(14, "dsw-icon-triangle-right-fill-regular");
			if (open) arrow.style.transform = "rotate(90deg)";
			chevronSlot.appendChild(arrow);
			holder.appendChild(chevronSlot);
			const text = shelfElement("span", parts.text);
			text.appendChild(shelfElement("span", parts.title ?? `${SHELF_PREFIX}-label`, label));
			holder.appendChild(text);
			const actions = shelfElement("span", parts.actions);
			const more = shelfElement("button", parts.iconButton ?? `${SHELF_PREFIX}-action`);
			more.setAttribute("type", "button");
			more.setAttribute("aria-label", t("shelf.actionsNamed", { name: label }));
			more.setAttribute("aria-haspopup", "menu");
			more.appendChild(shelfIcon(16, "dsw-icon-ellipsis-outline-regular"));
			more.addEventListener("click", (event) => {
				event.stopPropagation();
				openProjectMenu({
					workspaceId: view.workspaceId,
					path: view.path,
					title: label,
					rect: shelfAnchorBox(more, holder)
				});
			});
			actions.appendChild(more);
			holder.appendChild(actions);
			holder.addEventListener("click", (event) => {
				if (typeof event?.target?.closest === "function" && event.target.closest("button") !== null) return;
				setShelfProjectOpen(view.path, !open);
			});
			return holder;
		}

		/**
		 * One pinned Conversation drawn with the kernel's own session-row markup.
		 *
		 * @param row - session row.
		 * @param loose - whether it was pinned on its own (then it gets an unpin action).
		 * @param t - translator.
		 * @param parts - kernel class names of a session row.
		 * @returns the row element.
		 */
		function buildNativeShelfSession(row, loose, t, parts) {
			const holder = shelfElement("div", parts.row);
			holder.setAttribute("role", "treeitem");
			holder.setAttribute("tabindex", "0");
			holder.setAttribute("aria-selected", "false");
			holder.setAttribute("data-session-id", row.id);
			const slot = shelfElement("span", parts.slot ?? `${SHELF_PREFIX}-slot`);
			slot.appendChild(buildShelfStatus(row, t));
			holder.appendChild(slot);
			holder.appendChild(shelfElement("span", parts.title ?? `${SHELF_PREFIX}-session-title`, shelfSessionLabel(row, t)));
			const rest = shelfElement("span", parts.rest ?? `${SHELF_PREFIX}-time`);
			rest.appendChild(shelfElement("span", parts.time ?? `${SHELF_PREFIX}-time`, shelfTimeLabel(row.updatedAt, t)));
			holder.appendChild(rest);
			if (loose) {
				const actions = shelfElement("span", parts.actions ?? `${SHELF_PREFIX}-actions`);
				const unpin = shelfElement("button", parts.iconButton ?? `${SHELF_PREFIX}-action`);
				unpin.setAttribute("type", "button");
				unpin.setAttribute("aria-label", t("shelf.unpin"));
				unpin.setAttribute("title", t("shelf.unpin"));
				unpin.appendChild(shelfIcon(16, "dsw-icon-pin-fill-regular"));
				unpin.addEventListener("click", (event) => {
					event.stopPropagation();
					void unpinShelfSession(row.id);
				});
				actions.appendChild(unpin);
				holder.appendChild(actions);
			}
			holder.addEventListener("click", () => openShelfSession(row.id));
			return holder;
		}

		function buildShelfSession(row, loose, t, parts) {
			if (parts?.session !== null && parts?.session !== void 0) return buildNativeShelfSession(row, loose, t, parts.session);
			const holder = shelfElement("div", `${SHELF_PREFIX}-row ${SHELF_PREFIX}-session${loose ? ` ${SHELF_PREFIX}-loose` : ""}`);
			const main = shelfElement("button", `${SHELF_PREFIX}-main`);
			main.setAttribute("type", "button");
			main.setAttribute("data-session-id", row.id);
			main.appendChild(buildShelfStatus(row, t));
			main.appendChild(shelfElement("span", `${SHELF_PREFIX}-session-title`, shelfSessionLabel(row, t)));
			main.addEventListener("click", () => openShelfSession(row.id));
			holder.appendChild(main);
			if (loose) holder.appendChild(buildShelfSessionActions(row, t));
			return holder;
		}

		/**
		 * Hover actions of a pinned Conversation: unpin it from the shelf (the kernel still owns the flag).
		 *
		 * @param row - Session row.
		 * @param t - translator.
		 * @returns the action button.
		 */
		function buildShelfSessionActions(row, t) {
			const unpin = shelfElement("button", `${SHELF_PREFIX}-action`);
			unpin.setAttribute("type", "button");
			unpin.setAttribute("title", t("shelf.unpin"));
			unpin.setAttribute("aria-label", t("shelf.unpin"));
			unpin.appendChild(shelfElement("span", `${SHELF_PREFIX}-unpin`));
			unpin.addEventListener("click", (event) => {
				event.stopPropagation();
				void unpinShelfSession(row.id);
			});
			return unpin;
		}

		/**
		 * Unpin one Conversation. The row disappears through the workspaces subscription; a refusal (busy session)
		 * simply leaves it in place.
		 *
		 * @param sessionId - Session to unpin.
		 */
		async function unpinShelfSession(sessionId) {
			const service = workspacesService;
			if (service === void 0 || typeof service.unpinSession !== "function") return;
			try {
				await service.unpinSession(sessionId);
			} catch (_error) {
				/* Nothing to report: the row stays pinned exactly as the kernel wants it. */
			}
		}

		/**
		 * One pinned project: its row plus the Conversations when it is unfolded.
		 *
		 * @param view - workspace row.
		 * @param t - translator.
		 * @param parts - kernel class names (may be null).
		 * @returns the group element.
		 */
		/**
		 * The ⋯ action of a shelf row lives in the kernel's hover-only `rowActions`, so a keyboard or
		 * scripted click sees a zero box. Fall back to the row itself: the menu then hangs under it
		 * instead of snapping to the top-left corner.
		 *
		 * @param button - the action button.
		 * @param row - the row wrapper to measure instead.
		 * @returns a box shaped like `getBoundingClientRect()`.
		 */
		function shelfAnchorBox(button, row) {
			const box = typeof button.getBoundingClientRect === "function" ? button.getBoundingClientRect() : null;
			if (box !== null && (box.width > 0 || box.height > 0)) return { top: box.top, right: box.right, bottom: box.bottom, left: box.left, width: box.width, height: box.height };
			const fallback = typeof row.getBoundingClientRect === "function" ? row.getBoundingClientRect() : null;
			if (fallback === null) return { top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0 };
			return { top: fallback.top, right: fallback.right, bottom: fallback.bottom, left: fallback.left, width: fallback.width, height: fallback.height };
		}

		function buildShelfProject(view, t, parts) {
			const group = shelfElement("div", `${SHELF_PREFIX}-group`);
			const open = isShelfProjectOpen(view.path);
			const label = typeof view.title === "string" && view.title.trim() !== "" ? view.title : shelfFolderName(view.path);
			if (parts !== null) {
				group.appendChild(buildNativeShelfProject(view, label, open, t, parts));
			} else {
				const holder = shelfElement("div", `${SHELF_PREFIX}-row ${SHELF_PREFIX}-project`);
				holder.setAttribute("title", view.path);
				holder.setAttribute("data-open", open ? "true" : "false");
				const main = shelfElement("button", `${SHELF_PREFIX}-main`);
				main.setAttribute("type", "button");
				main.setAttribute("aria-expanded", open ? "true" : "false");
				const caretSlot = shelfElement("span", `${SHELF_PREFIX}-slot ${SHELF_PREFIX}-chevron-slot`);
				const caret = shelfElement("span", `${SHELF_PREFIX}-chevron`);
				caret.setAttribute("data-open", open ? "true" : "false");
				caretSlot.appendChild(caret);
				main.appendChild(caretSlot);
				const folderSlot = shelfElement("span", `${SHELF_PREFIX}-slot ${SHELF_PREFIX}-folder-slot`);
				folderSlot.appendChild(shelfElement("span", `${SHELF_PREFIX}-folder`));
				main.appendChild(folderSlot);
				main.appendChild(shelfElement("span", `${SHELF_PREFIX}-label`, label));
				main.addEventListener("click", () => setShelfProjectOpen(view.path, !open));
				holder.appendChild(main);
				const more = shelfElement("button", `${SHELF_PREFIX}-action`);
				more.setAttribute("type", "button");
				more.setAttribute("title", t("shelf.actions"));
				more.setAttribute("aria-label", t("shelf.actionsNamed", { name: label }));
				more.appendChild(shelfElement("span", `${SHELF_PREFIX}-more`));
				more.addEventListener("click", (event) => {
					event.stopPropagation();
					openProjectMenu({
						workspaceId: view.workspaceId,
						path: view.path,
						title: label,
						rect: shelfAnchorBox(more, holder)
					});
				});
				holder.appendChild(more);
				group.appendChild(holder);
			}
			if (open) for (const session of shelfSessionsFor(view)) group.appendChild(buildShelfSession(session, false, t, parts));
			return group;
		}

		/**
		 * The whole 置顶 group plus the 项目 sub-header that introduces the kernel's own rows.
		 *
		 * @param t - translator.
		 * @returns the shelf element.
		 */
		function buildShelf(t) {
			const projects = shelfProjects();
			const claimed = new Set();
			for (const view of projects) for (const id of Array.isArray(view.sessionIds) ? view.sessionIds : []) claimed.add(id);
			const loose = shelfLooseSessions(claimed);
			if (projects.length === 0 && loose.length === 0) return null;
			const parts = shelfNativeParts();
			const root = shelfElement("div", SHELF_PREFIX);
			root.setAttribute(SHELF_MARKER, "true");
			const head = shelfElement("div", `${SHELF_PREFIX}-head`);
			const fold = shelfElement("button", `${SHELF_PREFIX}-fold`);
			fold.setAttribute("type", "button");
			fold.setAttribute("aria-expanded", shelfState.collapsed ? "false" : "true");
			fold.setAttribute("aria-label", shelfState.collapsed ? t("shelf.unfold") : t("shelf.fold"));
			const caret = shelfElement("span", `${SHELF_PREFIX}-chevron`);
			caret.setAttribute("data-open", shelfState.collapsed ? "false" : "true");
			fold.appendChild(shelfElement("span", `${SHELF_PREFIX}-title`, t("shelf.title")));
			fold.appendChild(caret);
			fold.addEventListener("click", () => setShelfCollapsed(!shelfState.collapsed));
			head.appendChild(fold);
			root.appendChild(head);
			if (!shelfState.collapsed) {
				for (const view of projects) root.appendChild(buildShelfProject(view, t, parts));
				for (const row of loose) root.appendChild(buildShelfSession(row, true, t, parts));
			}
			root.appendChild(buildShelfGroupHead(t("shelf.projects"), null, true, parts));
			return root;
		}

		function shelfSignature(t) {
			const projects = shelfProjects();
			const claimed = new Set();
			const parts = [String(shelfState.collapsed), String(shelfState.workspacesCollapsed), shelfState.sort];
			for (const view of projects) {
				const sessions = [];
				for (const id of Array.isArray(view.sessionIds) ? view.sessionIds : []) claimed.add(id);
				for (const session of shelfSessionsFor(view)) sessions.push(`${session.id}${shelfStatusState(session)}`);
				parts.push(`${view.workspaceId}:${isShelfProjectOpen(view.path) ? "1" : "0"}:${sessions.join(",")}`);
			}
			for (const row of shelfLooseSessions(claimed)) parts.push(`pin:${row.id}:${shelfSessionLabel(row, t)}:${shelfStatusState(row)}`);
			return parts.join("|");
		}

		/**
		 * Hide workspace groups and Session rows the shelf already shows, and restore the ones it does not.
		 *
		 * @param tree - the kernel's `[role="tree"]`.
		 * @param pinned - workspace ids pinned into the shelf.
		 * @param loose - Session ids pinned on their own.
		 */
		function applyShelfVisibility(tree, pinned, loose) {
			if (tree === null || typeof tree.querySelectorAll !== "function") return;
			const mark = (node, hide) => {
				if (hide) node.setAttribute(SHELF_HIDDEN_MARKER, "true");
				else if (typeof node.removeAttribute === "function") node.removeAttribute(SHELF_HIDDEN_MARKER);
				if (node.style !== null && typeof node.style === "object") node.style.display = hide ? "none" : "";
			};
			for (const section of tree.querySelectorAll('[class*="groupSection"]') ?? []) {
				const row = typeof section.querySelector === "function" ? section.querySelector('[data-row-key^="workspace:"]') : null;
				const key = typeof row?.getAttribute === "function" ? row.getAttribute("data-row-key") ?? "" : "";
				mark(section, key.startsWith("workspace:") && pinned.has(key.slice(10)));
			}
			for (const row of tree.querySelectorAll('[data-row-key^="session:"]') ?? []) {
				const key = typeof row.getAttribute === "function" ? row.getAttribute("data-row-key") ?? "" : "";
				mark(row, loose.has(key.slice(8)));
			}
		}

		/**
		 * Fold button for the kernel's section header; hiding the list area is what folds the workspaces.
		 *
		 * @param root - the kernel's browser root.
		 * @param header - the section header.
		 * @param t - translator.
		 */
		function applyWorkspacesFold(root, header, t) {
			if (root === null || header === null || typeof header.insertBefore !== "function") return;
			let button = typeof header.querySelector === "function" ? header.querySelector(`[${SECTION_FOLD_MARKER}]`) : null;
			if (button === null) {
				button = shelfElement("button", `${SHELF_PREFIX}-section-fold`);
				button.setAttribute("type", "button");
				button.setAttribute(SECTION_FOLD_MARKER, "true");
				const caret = shelfElement("span", `${SHELF_PREFIX}-section-chevron`);
				caret.setAttribute("data-open", shelfState.workspacesCollapsed ? "false" : "true");
				button.appendChild(caret);
				button.addEventListener("click", () => setWorkspacesCollapsed(!shelfState.workspacesCollapsed));
				const label = typeof header.querySelector === "function" ? header.querySelector('[class*="sectionLabel"]') : null;
				if (label !== null && typeof label.insertAdjacentElement === "function") label.insertAdjacentElement("afterend", button);
				else header.appendChild(button);
			}
			button.setAttribute("aria-label", shelfState.workspacesCollapsed ? t("shelf.unfoldWorkspaces") : t("shelf.foldWorkspaces"));
			button.setAttribute("title", button.getAttribute("aria-label"));
			const caret = typeof button.querySelector === "function" ? button.querySelector(`.${SHELF_PREFIX}-section-chevron`) : null;
			if (caret !== null) caret.setAttribute("data-open", shelfState.workspacesCollapsed ? "false" : "true");
			const list = typeof root.querySelector === "function" ? root.querySelector('[class*="listArea"]') : null;
			if (list !== null && typeof list.style === "object") list.style.display = shelfState.workspacesCollapsed ? "none" : "";
			const shelf = typeof document.querySelector === "function" ? document.querySelector(`[${SHELF_MARKER}]`) : null;
			if (shelf !== null && typeof shelf.style === "object") shelf.style.display = shelfState.workspacesCollapsed ? "none" : "";
		}

		/**
		 * Find the browser root and its section header (the header is the direct child whose sibling holds the tree).
		 *
		 * @returns `{ root, header }` or null before the sidebar renders.
		 */
		function shelfAnchor() {
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return null;
			for (const header of document.querySelectorAll('[class*="sectionHeader"]') ?? []) {
				const root = header?.parentElement;
				if (root === null || root === void 0) continue;
				const tree = typeof root.querySelector === "function" ? root.querySelector('[role="tree"]') : null;
				if (tree !== null && tree !== void 0) return { root, header, tree, list: header.nextElementSibling ?? null };
			}
			return null;
		}

		/**
		 * Keep the shelf, the fold control and the hidden duplicates in sync with the sidebar and the stores.
		 *
		 * @param ctx - client context.
		 * @returns cleanup.
		 */
		/**
		 * The kernel keeps only the mounted project's Sessions in its store, so read the whole
		 * visible corpus from the host once and reuse it for every pinned project.
		 *
		 * @param ctx - plugin context.
		 */
		async function loadShelfRemoteSessions(ctx) {
			if (shelfRemoteLoading || Date.now() - shelfRemoteAt < 30_000) return;
			const remote = typeof ctx.get === "function" ? ctx.get("remote.session") : void 0;
			if (typeof remote?.list !== "function") {
				return;
			}
			shelfRemoteLoading = true;
			try {
				const answer = await remote.list({});
				const value = answer?.ok === true ? answer.value : answer;
				const items = Array.isArray(value?.items) ? value.items : [];
				for (const item of items) {
					const id = typeof item?.sessionId === "string" ? item.sessionId : item?.id;
					if (typeof id !== "string") continue;
					const projected = item?.projections?.values?.title;
					const title = typeof item?.title === "string" ? item.title : typeof projected === "string" ? projected : typeof projected?.val === "string" ? projected.val : null;
					shelfRemoteRows.set(id, { id, title, updatedAt: item.updatedAt, cwd: item.cwd, running: item.running === true, blank: item.blank === true || item?.sessionListMetadata?.blank === true, origin: item.origin });
				}
				shelfRemoteAt = Date.now();
			} catch (_error) {
				/* Older hosts may not expose session/list; the mounted rows still render. */
			} finally {
				shelfRemoteLoading = false;
				shelfRemotePoke?.();
			}
		}

		/**
		 * The kernel renders a workspace's Sessions only while its group is expanded, so a pinned
		 * project whose group is collapsed would show an empty group in the shelf. Expand it in the
		 * background (the group itself stays hidden) and collapse it again once it is unpinned.
		 *
		 * @param tree - the sidebar tree.
		 * @param projects - pinned workspace rows.
		 */
		function ensurePinnedGroupsOpen(tree, projects) {
			if (typeof tree?.querySelector !== "function") return;
			const wanted = new Set(projects.map((view) => String(view.workspaceId)));
			for (const view of projects) {
				const key = String(view.workspaceId);
				if (shelfAutoOpen.has(key)) continue;
				const row = tree.querySelector(`[data-row-key="workspace:${key}"]`);
				if (row === null || typeof row.getAttribute !== "function" || row.getAttribute("aria-expanded") !== "false") continue;
				shelfAutoOpen.add(key);
				if (typeof row.click === "function") row.click();
			}
			for (const key of [...shelfAutoOpen]) {
				if (wanted.has(key)) continue;
				shelfAutoOpen.delete(key);
				const row = tree.querySelector(`[data-row-key="workspace:${key}"]`);
				if (row !== null && typeof row.getAttribute === "function" && row.getAttribute("aria-expanded") === "true" && typeof row.click === "function") row.click();
			}
		}

		let shelfAutoOpen = new Set();
		/** Rows fetched from the host's session list, for projects the kernel has not mounted. */
		const shelfRemoteRows = new Map();
		let shelfRemoteLoading = false;
		let shelfRemoteAt = 0;
		/** Wakes the shelf sync after an asynchronous fetch. */
		let shelfRemotePoke = null;

		function installPinnedShelf(ctx) {
			if (typeof document === "undefined" || typeof document.body === "undefined") return () => void 0;
			let writing = false;
			let signature = "";
			const uiSession = typeof ctx.get === "function" ? ctx.get("uiSession") : void 0;
			shelfStatuses = uiSession?.sessionStatus ?? null;
			/* A fresh installation may follow a previous one that fetched before the Host had rows. */
			shelfRemoteAt = 0;
			const sync = () => {
				writing = true;
				try {
					const t = ctx.locale.bind(NS);
					const anchor = shelfAnchor();
					if (anchor === null) return;
					const projects = shelfProjects();
					ensurePinnedGroupsOpen(anchor.tree, projects);
					const byId = sessionsList?.getSnapshot()?.byId ?? {};
					const missingMembers = projects.some((view) => {
						const ids = Array.isArray(view.sessionIds) ? view.sessionIds : [];
						return ids.length === 0 || ids.some((id) => byId[id] === void 0 && !shelfRemoteRows.has(id));
					});
					if (missingMembers) void loadShelfRemoteSessions(ctx);
					const next = shelfSignature(t);
					const existing = typeof document.querySelector === "function" ? document.querySelector(`[${SHELF_MARKER}]`) : null;
					if (next !== signature || existing === null) {
						signature = next;
						const shelf = buildShelf(t);
						if (existing !== null && typeof existing.remove === "function") existing.remove();
						if (shelf !== null) anchor.root.insertBefore(shelf, anchor.list);
					}
					const pinned = new Set(projects.map((view) => view.workspaceId));
					const claimed = new Set();
					for (const view of projects) for (const id of Array.isArray(view.sessionIds) ? view.sessionIds : []) claimed.add(id);
					applyShelfVisibility(anchor.tree, pinned, new Set(shelfLooseSessions(claimed).map((row) => row.id)));
					applyWorkspacesFold(anchor.root, anchor.header, t);
				} catch (_error) {
					/* A reshaped sidebar must not take the rest of the plugin down; the next sync retries. */
				} finally {
					writing = false;
				}
			};
			let frame = 0;
			const schedule = () => {
				if (writing) return;
				if (frame !== 0) return;
				frame = requestAnimationFrame(() => {
					frame = 0;
					sync();
				});
			};
			const observer = new MutationObserver((records) => {
				if (writing) return;
				const inside = records.every((record) => {
					const node = record.target;
					return typeof node?.closest === "function" && node.closest(`[${SHELF_MARKER}]`) !== null;
				});
				if (!inside) schedule();
			});
			observer.observe(document.body, { childList: true, subtree: true });
			const stops = [
				subscribeShelf(schedule),
				subscribeProjects(schedule),
				subscribeItems(schedule),
				subscribeUnread(schedule),
				shelfStatuses?.subscribe?.(schedule) ?? (() => void 0),
				sessionsList.subscribe(schedule),
				workspacesList.subscribe(schedule)
			];
			shelfRemotePoke = schedule;
			globalThis.window?.addEventListener?.("resize", schedule);
			sync();
			return () => {
				for (const stop of stops) stop();
				shelfStatuses = null;
				shelfRemotePoke = null;
				globalThis.window?.removeEventListener?.("resize", schedule);
				observer.disconnect();
				if (frame !== 0) cancelAnimationFrame(frame);
				const shelf = typeof document.querySelector === "function" ? document.querySelector(`[${SHELF_MARKER}]`) : null;
				if (shelf !== null && typeof shelf.remove === "function") shelf.remove();
				for (const node of document.querySelectorAll?.(`[${SHELF_HIDDEN_MARKER}]`) ?? []) {
					if (typeof node.removeAttribute === "function") node.removeAttribute(SHELF_HIDDEN_MARKER);
					if (node.style !== null && typeof node.style === "object") node.style.display = "";
				}
				const fold = document.querySelector?.(`[${SECTION_FOLD_MARKER}]`);
				if (fold !== null && typeof fold.remove === "function") fold.remove();
			};
		}
		// #endregion

		// #region Relink
		/*
		 * 未分组 is not a workspace: the bullet list has no workspace record, so its header renders without the ⋯
		 * menu, and a session lands there when its stored header cwd matches no workspace path (the folder was
		 * renamed, or the workspace registration was lost). The kernel has no "move a session into a workspace"
		 * call, so the host half rewrites that one header frame and attaches the session (see index.js
		 * `relinkSessions`). This region only finds the stranded rows and asks where they should go.
		 */

		/** Marker class on the button this plugin injects into the 未分组 header row. */
		const RELINK_BUTTON_CLASS = "dsm-relink-button";

		/** The 未分组 row: the kernel keys every project row by its workspace id, and the ungrouped bucket has none. */
		const UNGROUPED_ROW_SELECTOR = '[data-row-key="workspace:"]';

		/**
		 * Sessions that belong to no workspace at all.
		 *
		 * Accounting is the only reliable signal: a session may have a perfectly valid cwd and still be stranded,
		 * and a session whose folder disappeared is stranded too, so this compares ids with every workspace's
		 * `sessionIds` instead of comparing paths.
		 *
		 * @returns `[{ id, title, cwd }]`, in snapshot order.
		 */
		function orphanSessions() {
			const snapshot = sessionsList?.getSnapshot?.();
			const byId = snapshot?.byId;
			if (byId === null || byId === void 0 || typeof byId !== "object") return [];
			const accounted = new Set();
			for (const workspace of workspaceViews()) {
				for (const id of Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []) accounted.add(id);
			}
			const archived = archivedSnapshot();
			const rows = [];
			for (const [id, row] of Object.entries(byId)) {
				if (accounted.has(id) || archived.has(id)) continue;
				if (row === null || typeof row !== "object") continue;
				/* Match the sidebar's own visibility rule: subagent sessions and the provisional blank row never get a row. */
				if (row.origin === "subagent") continue;
				if (row.blank === true) continue;
				rows.push({
					id,
					title: typeof row.title === "string" ? row.title : "",
					cwd: typeof row.cwd === "string" ? row.cwd : ""
				});
			}
			return rows;
		}

		/**
		 * The folder the dialog starts with: the one project whose path is the common folder of every stranded
		 * session, when there is exactly one.
		 *
		 * @param sessions - the orphan rows.
		 * @returns a workspace path, or `""`.
		 */
		function defaultRelinkTarget(sessions) {
			const folders = new Set(sessions.map((entry) => entry.cwd).filter((cwd) => cwd !== ""));
			if (folders.size !== 1) return "";
			const [folder] = [...folders];
			const match = workspaceViews().find((workspace) => typeof workspace.path === "string" && workspace.path === folder);
			return match === void 0 ? "" : match.path;
		}

		/** Select value meaning "every stranded session", because `""` is a real cwd (a session with no folder). */
		const RELINK_ALL_SOURCES = "__all";

		/**
		 * The distinct source folders of the stranded sessions, most populated first.
		 *
		 * The rows a user means are almost always one folder's: after a rename, every conversation from the old
		 * folder shares the stale cwd, while unrelated orphans keep their own. Filtering by source keeps the list
		 * down to that folder instead of every session the ledger ever lost track of.
		 *
		 * @param sessions - the orphan rows.
		 * @returns `[{ cwd, count }]`.
		 */
		function relinkSources(sessions) {
			const counts = new Map();
			for (const entry of sessions) counts.set(entry.cwd, (counts.get(entry.cwd) ?? 0) + 1);
			return [...counts.entries()].map(([cwd, count]) => ({ cwd, count })).sort((left, right) => right.count - left.count);
		}

		/**
		 * The source the dialog starts on: the busiest folder that is not a registered project, which is what a
		 * renamed (or deleted) project folder looks like from here.
		 *
		 * @param sources - `relinkSources(sessions)`.
		 * @returns a cwd, or `RELINK_ALL_SOURCES`.
		 */
		function defaultRelinkSource(sources) {
			const known = new Set();
			for (const workspace of workspaceViews()) if (typeof workspace.path === "string" && workspace.path !== "") known.add(workspace.path);
			const stale = sources.find((entry) => !known.has(entry.cwd));
			return stale === void 0 ? RELINK_ALL_SOURCES : stale.cwd;
		}

		/** The open relink dialog request, or null. */
		let relinkRequest = null;
		let relinkSeq = 0;
		const relinkListeners = new Set();

		function publishRelink() {
			for (const listener of [...relinkListeners]) {
				try {
					listener();
				} catch (_error) {
					/* A broken listener must not stop the others. */
				}
			}
		}

		function subscribeRelink(listener) {
			relinkListeners.add(listener);
			return () => {
				relinkListeners.delete(listener);
			};
		}

		function readRelink() {
			return relinkRequest;
		}

		/** Open the dialog with a fresh snapshot of the stranded sessions. */
		function openRelinkDialog() {
			const sessions = orphanSessions();
			const sources = relinkSources(sessions);
			relinkSeq += 1;
			relinkRequest = {
				seq: relinkSeq,
				sessions,
				sources,
				source: defaultRelinkSource(sources),
				target: defaultRelinkTarget(sessions),
				busy: false,
				error: null
			};
			publishRelink();
		}

		/**
		 * The rows the dialog is currently about: the whole list, or one source folder's.
		 * @param request - the open request.
		 * @returns the orphan rows to relink.
		 */
		function relinkChosen(request) {
			if (request.source === RELINK_ALL_SOURCES) return request.sessions;
			return request.sessions.filter((entry) => entry.cwd === request.source);
		}

		function closeRelinkDialog() {
			if (relinkRequest === null) return;
			relinkRequest = null;
			publishRelink();
		}

		function updateRelink(patch) {
			if (relinkRequest === null) return;
			relinkRequest = { ...relinkRequest, ...patch };
			publishRelink();
		}

		/**
		 * Ask for a folder with the host picker and use it as the target.
		 * @param t - the string function.
		 */
		async function chooseRelinkFolder(t) {
			if (relinkRequest === null || relinkRequest.busy) return;
			try {
				const picked = await pickDirectory(t);
				if (typeof picked === "string" && picked !== "") updateRelink({ target: picked, error: null });
			} catch (error) {
				updateRelink({ error: t("project.failedWith", { message: error instanceof Error ? error.message : String(error) }) });
			}
		}

		/**
		 * Run the relink: hand the ids and the target folder to the host, then close and report the counts.
		 * @param t - the string function.
		 */
		async function saveRelink(t) {
			const request = relinkRequest;
			if (request === null || request.busy) return;
			if (request.target.trim() === "") {
				updateRelink({ error: t("relink.noTarget") });
				return;
			}
			updateRelink({ busy: true, error: null });
			const remote = sessionMenuRemote;
			if (remote === void 0 || typeof remote.relinkSessions !== "function") {
				updateRelink({ busy: false, error: t("relink.unavailable") });
				return;
			}
			const chosen = relinkChosen(request);
			if (chosen.length === 0) {
				updateRelink({ busy: false, error: t("relink.empty") });
				return;
			}
			const ids = chosen.map((entry) => entry.id);
			const result = await callHost(() => remote.relinkSessions(ids, request.target.trim()));
			if (!result.ok) {
				updateRelink({ busy: false, error: t("project.failedWith", { message: result.message }) });
				return;
			}
			const value = result.value;
			const linked = typeof value?.linked === "number" ? value.linked : 0;
			if (value?.ok !== true && linked === 0) {
				const reason = businessFailure(value, t);
				updateRelink({ busy: false, error: reason === "" ? t("relink.failedShort") : t("project.failedWith", { message: reason }) });
				return;
			}
			const failed = typeof value.failed === "number" ? value.failed : 0;
			closeRelinkDialog();
			showOpenFailure(failed > 0 ? `${t("relink.done", { linked })} · ${t("relink.failed", { failed })}` : t("relink.done", { linked }));
		}

		/** One stranded session line inside the dialog. */
		function RelinkSessionRow({ entry, t }) {
			const label = entry.title !== "" ? entry.title : t("relink.untitled");
			return h("div", { className: "dsm-relink-row" }, h("span", { className: "dsm-relink-title" }, label), h("span", {
				className: "dsm-relink-path"
			}, entry.cwd !== "" ? entry.cwd : t("relink.noFolder")));
		}

		/** The relink dialog body: the stranded rows, the target folder, and the two footer buttons. */
		function RelinkForm({ request, t }) {
			const workspaces = workspaceViews();
			const target = request.target;
			const known = workspaces.some((workspace) => workspace.path === target);
			const options = workspaces.map((workspace) => h("option", {
				key: workspace.workspaceId,
				value: typeof workspace.path === "string" ? workspace.path : ""
			}, `${typeof workspace.title === "string" ? workspace.title : ""} — ${typeof workspace.path === "string" ? workspace.path : ""}`));
			const chosen = relinkChosen(request);
			const sources = request.sources ?? [];
			const list = chosen.length === 0
				? [h("div", { className: "dsm-relink-empty" }, t("relink.empty"))]
				: chosen.map((entry) => h(RelinkSessionRow, { key: entry.id, entry, t }));
			return h(primitives.Modal, {
				open: true,
				onClose: closeRelinkDialog,
				closeLabel: t("close"),
				title: t("relink.title"),
				description: t("relink.desc"),
				className: "dsm-relink-modal",
				footer: h(Fragment, null, h(primitives.Button, {
					variant: "outline",
					disabled: request.busy,
					onClick: closeRelinkDialog
				}, t("project.cancel")), h(primitives.Button, {
					variant: "outline",
					disabled: request.busy || chosen.length === 0 || target === "",
					onClick: () => {
						void saveRelink(t);
					}
				}, request.busy ? t("relink.busy") : t("relink.confirmCount", { n: chosen.length }))),
				children: [
					h("div", { className: "dsm-project-field" }, h("span", { className: "dsm-project-label" }, t("relink.source")), h("select", {
						className: "dsm-project-input",
						value: request.source,
						disabled: request.busy,
						"aria-label": t("relink.source"),
						onChange: (event) => {
							const value = event.target.value;
							const match = workspaces.find((workspace) => workspace.path === value);
							updateRelink(match === void 0 ? { source: value } : { source: value, target: value });
						}
					}, [h("option", { key: "__all", value: RELINK_ALL_SOURCES }, t("relink.allSources", { n: request.sessions.length })), ...sources.map((entry) => h("option", {
						key: entry.cwd === "" ? "__none" : entry.cwd,
						value: entry.cwd
					}, `${entry.cwd !== "" ? entry.cwd : t("relink.noFolder")} · ${entry.count}`))])),
					h("div", { className: "dsm-project-field" }, h("span", { className: "dsm-project-label" }, t("relink.listTitle")), h("div", {
						className: "dsm-relink-list"
					}, list)),
					h("div", { className: "dsm-project-field" }, h("span", { className: "dsm-project-label" }, t("relink.target")), h("select", {
						className: "dsm-project-input",
						value: known ? target : "",
						disabled: request.busy,
						"aria-label": t("relink.target"),
						onChange: (event) => updateRelink({ target: event.target.value })
					}, [h("option", { key: "", value: "" }, t("relink.choose")), ...options, known || target === "" ? null : h("option", {
						key: "__picked",
						value: target
					}, target)]), h("div", { className: "dsm-project-folder-path" }, target !== "" ? target : t("relink.noTargetPath")), h("button", {
						type: "button",
						className: "dsm-project-link",
						disabled: request.busy,
						onClick: () => {
							void chooseRelinkFolder(t);
						}
					}, t("relink.otherFolder"))),
					request.error === null ? null : h("div", { className: "dsm-error-text", role: "alert" }, request.error)
				]
			});
		}

		/** Overlay host: renders the dialog only while a request exists. */
		function RelinkDialog({ t }) {
			const request = React.useSyncExternalStore(subscribeRelink, readRelink, readRelink);
			if (request === null) return null;
			return h(RelinkForm, { key: request.seq, request, t });
		}

		/**
		 * Put a relink button on the 未分组 header row (the one row the kernel gives no ⋯ menu), and keep it in
		 * sync: it exists only while there is something to relink.
		 *
		 * @param ctx - plugin context.
		 * @returns cleanup.
		 */
		function installRelinkButton(ctx) {
			const body = typeof document === "undefined" ? null : document?.body ?? null;
			if (body === null || typeof body.addEventListener !== "function") return () => {};
			const t = typeof ctx?.locale?.bind === "function" ? ctx.locale.bind(NS) : (key) => zh[key] ?? key;

			const onClick = (event) => {
				const target = event?.target;
				if (target === null || target === void 0 || typeof target !== "object") return;
				const element = typeof target.closest === "function" ? target : target.parentElement;
				if (element === null || element === void 0 || typeof element.closest !== "function") return;
				if (element.closest(`.${RELINK_BUTTON_CLASS}`) === null) return;
				if (typeof event.preventDefault === "function") event.preventDefault();
				if (typeof event.stopPropagation === "function") event.stopPropagation();
				openRelinkDialog();
			};

			/** Create the row button (detached): an icon button next to the kernel's own "new session" one. */
			const createButton = () => {
				const button = document.createElement("button");
				button.type = "button";
				button.className = `dsm-icon-button ${RELINK_BUTTON_CLASS}`;
				button.title = t("relink.button");
				if (typeof button.setAttribute === "function") button.setAttribute("aria-label", t("relink.button"));
				return button;
			};

			/**
			 * Idempotent: exactly one button inside the current 未分组 row while stranded sessions exist, none
			 * anywhere else. Stale buttons are removed instead of being reused, because the kernel may re-render
			 * the row (and keep the old element unnoticed).
			 */
			const sync = () => {
				const row = typeof document.querySelector === "function" ? document.querySelector(UNGROUPED_ROW_SELECTOR) : null;
				const wanted = orphanSessions().length > 0;
				const buttons = typeof document.querySelectorAll === "function" ? document.querySelectorAll(`.${RELINK_BUTTON_CLASS}`) : [];
				for (const button of buttons) {
					if (button === null || typeof button !== "object") continue;
					const inside = row !== null && typeof row.contains === "function" && row.contains(button);
					if (inside && wanted) continue;
					if (typeof button.remove === "function") button.remove();
				}
				if (!wanted || row === null || typeof row !== "object") return;
				const existing = typeof row.querySelector === "function" ? row.querySelector(`.${RELINK_BUTTON_CLASS}`) : null;
				if (existing !== null) return;
				if (typeof document.createElement !== "function") return;
				const actions = typeof row.querySelector === "function" ? row.querySelector(WORKSPACE_ACTIONS_SELECTOR) : null;
				const holder = actions !== null && typeof actions.appendChild === "function" ? actions : row;
				const button = createButton();
				if (typeof holder.insertBefore === "function" && holder.firstChild !== null && holder.firstChild !== void 0) holder.insertBefore(button, holder.firstChild);
				else if (typeof holder.appendChild === "function") holder.appendChild(button);
			};

			let frame = 0;
			const schedule = () => {
				if (frame !== 0) return;
				if (typeof requestAnimationFrame !== "function") {
					sync();
					return;
				}
				frame = requestAnimationFrame(() => {
					frame = 0;
					sync();
				});
			};

			body.addEventListener("click", onClick, true);
			const observer = typeof MutationObserver === "function" ? new MutationObserver(() => schedule()) : null;
			if (observer !== null) observer.observe(body, { childList: true, subtree: true });
			const unsubscribes = [subscribeItems(schedule), subscribeRelink(schedule)];
			if (sessionsList !== void 0 && typeof sessionsList.subscribe === "function") unsubscribes.push(sessionsList.subscribe(schedule));
			if (workspacesList !== void 0 && typeof workspacesList.subscribe === "function") unsubscribes.push(workspacesList.subscribe(schedule));
			if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", schedule);
			sync();
			return () => {
				body.removeEventListener("click", onClick, true);
				if (observer !== null) observer.disconnect();
				for (const unsubscribe of unsubscribes) unsubscribe();
				if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", schedule);
				if (frame !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
				closeRelinkDialog();
				const buttons = typeof document.querySelectorAll === "function" ? document.querySelectorAll(`.${RELINK_BUTTON_CLASS}`) : [];
				for (const button of buttons) if (button !== null && typeof button.remove === "function") button.remove();
			};
		}
		// #endregion

		// #region Export
		/**
		 * How many message events one `session/page` request may return, and how many pages one export may read.
		 * The bound exists so a pathological log cannot turn a menu click into an unbounded read: 40 × 200 covers
		 * every session this plugin has met so far and stops there.
		 */
		const EXPORT_PAGE_MESSAGES = 200;
		const EXPORT_MAX_PAGES = 40;

		/** Role → string key, for the two renderers. Only the conversation is exported, so there are two roles. */
		const EXPORT_ROLE_KEYS = {
			user: "export.roleUser",
			assistant: "export.roleAssistant"
		};

		/** Text the platform injects into a user turn (context, reminders) — nobody typed it, so it is not exported. */
		const EXPORT_INJECTED = /<system-reminder>[\s\S]*?<\/system-reminder>/g;

		/**
		 * Self-contained stylesheet for the HTML export.
		 *
		 * The document mirrors the app's own chat surface: the user on the right in a filled bubble, the agent on the
		 * left in a bordered one, one time-and-copy line under each. Every rule is inline — no font, no image, no
		 * script source outside the file — because the file has to survive being mailed around, and dark mode is
		 * honoured through `prefers-color-scheme` alone.
		 */
		const EXPORT_CHAT_CSS = [
			':root{--bg:#f7f8fa;--fg:#1c1c1e;--muted:#6b6b70;--border:#e5e5ea;--card:#fff;--user-bg:#4d6bfe;--user-fg:#fff;--avatar:#e8eaf2}',
			'@media (prefers-color-scheme:dark){:root{--bg:#16171a;--fg:#e8e8ea;--muted:#9a9aa0;--border:#2c2d33;--card:#22242a;--user-bg:#3f5bd9;--user-fg:#fff;--avatar:#2c2f3a}}',
			'*{box-sizing:border-box}',
			'body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.7 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif}',
			'.wrap{max-width:820px;margin:0 auto;padding:32px 20px 64px}',
			'header h1{font-size:22px;margin:0 0 8px}',
			'.meta{color:var(--muted);font-size:12px;display:flex;flex-wrap:wrap;gap:6px 14px;margin:0 0 28px}',
			'.row{display:flex;gap:10px;margin:0 0 22px;align-items:flex-start}',
			'.row.user{flex-direction:row-reverse}',
			'.avatar{flex:none;width:30px;height:30px;border-radius:50%;background:var(--avatar);color:var(--muted);font-size:12px;display:flex;align-items:center;justify-content:center;user-select:none}',
			'.column{max-width:78%;min-width:0;display:flex;flex-direction:column}',
			'.row.user .column{align-items:flex-end}',
			'.bubble{white-space:pre-wrap;word-break:break-word;padding:10px 14px;border-radius:14px;background:var(--card);color:var(--fg);border:1px solid var(--border);box-shadow:0 1px 2px rgba(0,0,0,.04)}',
			'.row.user .bubble{background:var(--user-bg);color:var(--user-fg);border-color:transparent}',
			'.line{display:flex;gap:8px;align-items:center;margin:4px 2px 0;color:var(--muted);font-size:11px}',
			'.copy{border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:0;opacity:.75;text-decoration:underline;text-underline-offset:2px}',
			'.copy:hover{opacity:1}',
			'@media print{body{background:#fff}.wrap{max-width:none;padding:0}.copy{display:none}.row{break-inside:avoid}.bubble{box-shadow:none}}'
		].join("");

		/**
		 * The most recent export outcome: `{ seq, kind, messages, characters, path }`, null when there is none.
		 * The increasing `seq` keys the dialog so two exports in a row never reuse one instance.
		 */
		let exportResult = null;
		let exportResultSeq = 0;
		const exportResultListeners = new Set();

		function subscribeExportResult(listener) {
			exportResultListeners.add(listener);
			return () => {
				exportResultListeners.delete(listener);
			};
		}

		function readExportResult() {
			return exportResult;
		}

		/** Report the outcome on the overlay: the menu that started the export is closed by the time it lands. */
		function publishExportResult(result) {
			exportResultSeq += 1;
			exportResult = { seq: exportResultSeq, ...result };
			for (const listener of [...exportResultListeners]) listener();
		}

		function dismissExportResult() {
			if (exportResult === null) return;
			exportResult = null;
			for (const listener of [...exportResultListeners]) listener();
		}

		/**
		 * The export the dialog is setting up right now: `null` when it is closed, otherwise
		 * `{ seq, outlet, sessionId, title, t, phase, messages, selected, directory, busy, error }`.
		 *
		 * `phase` is `loading` while the history is read, `ready` when the dialog can show it, `error` when the read
		 * failed. `selected` holds the durable `seq` of every message to export and is always *replaced*, never
		 * mutated, so React sees a new value. `outlet` is `copy` / `md` / `html` / `print`, and `directory` is an
		 * absolute path or "" for the host's own default (the Downloads folder).
		 */
		let exportRequest = null;
		let exportRequestSeq = 0;
		const exportRequestListeners = new Set();

		function subscribeExportRequest(listener) {
			exportRequestListeners.add(listener);
			return () => {
				exportRequestListeners.delete(listener);
			};
		}

		function readExportRequest() {
			return exportRequest;
		}

		function notifyExportRequest() {
			for (const listener of [...exportRequestListeners]) listener();
		}

		/** Merge one change into the pending export (no-op once the dialog is closed). */
		function patchExportRequest(patch) {
			if (exportRequest === null) return;
			exportRequest = { ...exportRequest, ...patch };
			notifyExportRequest();
		}

		function closeExportRequest() {
			if (exportRequest === null) return;
			exportRequest = null;
			notifyExportRequest();
		}

		/** Tick the newest `count` messages, `-1` for everything and `0` for nothing. */
		function applyExportRange(count) {
			const request = exportRequest;
			if (request === null || request.phase !== "ready") return;
			const messages = request.messages;
			const kept = count < 0 ? messages : count === 0 ? [] : messages.slice(Math.max(0, messages.length - count));
			patchExportRequest({ selected: new Set(kept.map((message) => message.seq)), error: "" });
		}

		/** Tick or untick one message. */
		function toggleExportMessage(seq) {
			const request = exportRequest;
			if (request === null || request.busy === true) return;
			const selected = new Set(request.selected);
			if (selected.has(seq)) selected.delete(seq);
			else selected.add(seq);
			patchExportRequest({ selected, error: "" });
		}

		/**
		 * Open the export dialog for one outlet and read the history it will show.
		 *
		 * The read happens before anything is rendered, because a preview the user cannot trust is worse than a
		 * spinner: the rows in the dialog are exactly the messages the export will contain, selected the same way.
		 *
		 * @param outlet - `copy`, `md`, `html` or `print`.
		 * @param sessionId - the session to export.
		 * @param title - its display title.
		 * @param t - string function.
		 */
		async function openExportPicker(outlet, sessionId, title, t) {
			exportRequestSeq += 1;
			const seq = exportRequestSeq;
			exportRequest = {
				seq,
				outlet,
				sessionId,
				title,
				t,
				phase: "loading",
				messages: [],
				selected: new Set(),
				directory: "",
				busy: false,
				error: ""
			};
			notifyExportRequest();
			try {
				/* The mount is asynchronous and its handles are cleared on unmount, so a click that arrives after a
				   teardown has to put the Remote back before anything can be read through it. */
				if ((sessionRemote === void 0 || sessionMenuRemote === void 0) && pluginCtx !== void 0) {
					await mountRemote(pluginCtx);
					await loadHostPlatform();
				}
				const history = await readSessionHistory(sessionId);
				if (!history.ok) throw new Error(reasonOfExport(history.message, t));
				const messages = recordsToMessages(history.records);
				if (messages.length === 0) throw new Error(t("export.empty"));
				if (exportRequest === null || exportRequest.seq !== seq) return;
				patchExportRequest({ phase: "ready", messages, selected: new Set(messages.map((message) => message.seq)), error: "" });
			} catch (reason) {
				if (exportRequest === null || exportRequest.seq !== seq) return;
				patchExportRequest({ phase: "error", error: reason instanceof Error ? reason.message : String(reason) });
			}
		}

		/**
		 * Flatten one content-block array into plain text.
		 *
		 * Block shapes belong to the kernel and grow over time, so every field is probed and an unknown block
		 * contributes nothing rather than throwing: an export degrades to fewer lines, never to a failed read.
		 *
		 * @param content - a message's `content` (an array of blocks, or a plain string on older events).
		 * @returns the concatenated text.
		 */
		function blocksToText(content) {
			if (typeof content === "string") return content;
			if (!Array.isArray(content)) return "";
			const parts = [];
			for (const block of content) {
				if (typeof block === "string") {
					parts.push(block);
					continue;
				}
				if (block === null || typeof block !== "object") continue;
				if (typeof block.text === "string") {
					parts.push(block.text);
					continue;
				}
				if (typeof block.content === "string") parts.push(block.content);
			}
			return parts.join("\n\n");
		}

		/**
		 * One durable event as an exportable message.
		 *
		 * Only the conversation is exported. A tool *call* stays as its name alone — the call's input and result are
		 * routinely megabytes of file contents and would bury the dialogue — and every non-conversation event
		 * (approvals, jobs, todos, compaction, hooks) is dropped.
		 *
		 * @param event - `{ type, seq, time, data }`.
		 * @returns `{ role, text }`, or `undefined` when the event carries no conversation text.
		 */
		/** Drop the injected blocks and the blank space they leave behind. */
		function stripInjectedText(text) {
			return text.replace(EXPORT_INJECTED, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
		}

		/**
		 * One durable event as an exportable message.
		 *
		 * Only what the user wrote and what the agent answered is exported: tool calls, approvals, jobs, todos,
		 * compaction, hooks and every process row carry no dialogue, and the context the platform injects into a user
		 * turn is stripped — a transcript with `system-reminder` blocks in it is not a transcript somebody wrote.
		 *
		 * @param event - `{ type, seq, time, data }`.
		 * @returns `{ role, text }`, or `undefined` when the event carries no conversation text.
		 */
		function eventToExportMessage(event) {
			if (event === null || typeof event !== "object") return void 0;
			if (event.type !== "user/message" && event.type !== "assistant/message") return void 0;
			const data = event.data ?? {};
			/* An assistant turn carries thinking blocks next to the answer; only `text` blocks are the answer, and the
			   user side is filtered the same way so no plugin-authored block can leak into the transcript. */
			const text = Array.isArray(data.content)
				? data.content.filter((block) => block !== null && typeof block === "object" && block.type === "text" && typeof block.text === "string").map((block) => block.text).join("\n\n")
				: blocksToText(data.content);
			const clean = event.type === "user/message" ? stripInjectedText(text) : text.trim();
			return clean === "" ? void 0 : { role: event.type === "user/message" ? "user" : "assistant", text: clean };
		}

		/**
		 * Fold one session's paged records into conversation messages, in log order.
		 * @param records - `{ type: "event", event }` entries as `session/page` returns them.
		 * @returns the messages, each with `{ role, text, time? }`.
		 */
		function recordsToMessages(records) {
			const messages = [];
			let lastSeq = -1;
			for (const record of records) {
				if (record === null || typeof record !== "object" || record.type !== "event") continue;
				const event = record.event;
				if (event === null || typeof event !== "object") continue;
				const seq = typeof event.seq === "number" ? event.seq : void 0;
				/* A page boundary can repeat the event it cut on; the durable seq is the identity. */
				if (seq !== void 0) {
					if (seq <= lastSeq) continue;
					lastSeq = seq;
				}
				const message = eventToExportMessage(event);
				if (message === void 0) continue;
				const entry = { ...message, seq };
				if (typeof event.time === "number") entry.time = event.time;
				messages.push(entry);
			}
			return messages;
		}

		/** One timestamp as `YYYY-MM-DD HH:MM` in the reader's own time zone; "" when there is none. */
		function formatTime(time) {
			if (typeof time !== "number") return "";
			const date = new Date(time);
			if (Number.isNaN(date.getTime())) return "";
			const pad = (value) => String(value).padStart(2, "0");
			return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
		}

		/** `YYYYMMDD-HHmm`, so two exports of the same session never collide. */
		function formatStamp(now) {
			const date = new Date(now);
			const pad = (value) => String(value).padStart(2, "0");
			return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
		}

		/**
		 * Base file name for one export: the session title, made safe for the file systems the app runs on, plus a
		 * timestamp. The result is still only a *suggestion* — the host is what turns it into a path, and it is the
		 * host that refuses a name it cannot use.
		 *
		 * @param title - the session's display title (may be empty).
		 * @param sessionId - fallback when there is no usable title.
		 * @param now - epoch milliseconds.
		 * @returns a name without an extension.
		 */
		function exportBaseName(title, sessionId, now) {
			const raw = typeof title === "string" && title.trim() !== "" ? title.trim() : sessionId;
			/* `/` and `\` split paths, `:` is illegal on Windows and drawn as `/` by Finder; control characters are never printable. */
			const safe = raw
				.replace(/[\\/:*?"<>|]/g, "-")
				.replace(/[\u0000-\u001f\u007f]/g, "")
				.replace(/\s+/g, " ")
				.replace(/^[.\s]+/, "")
				.trim()
				.slice(0, 60)
				.trim();
			const base = safe === "" || safe === "." || safe === ".." ? sessionId : safe;
			return `${base}-${formatStamp(now)}`;
		}

		/** Escape one string for HTML text and attribute positions. */
		function escapeHtml(value) {
			return String(value).replace(/[&<>"']/g, (character) => ({
				"&": "&amp;",
				"<": "&lt;",
				">": "&gt;",
				"\"": "&quot;",
				"'": "&#39;"
			}[character]));
		}

		/**
		 * Render the whole conversation as Markdown.
		 * @param messages - from `recordsToMessages`.
		 * @param meta - `{ title, sessionId, cwd, exportedAt }`.
		 * @param t - string function.
		 * @returns the document, ending in one newline.
		 */
		function historyToMarkdown(messages, meta, t) {
			const lines = [`# ${meta.title}`, ""];
			lines.push(`- ${t("export.metaSession")}: \`${meta.sessionId}\``);
			if (typeof meta.cwd === "string" && meta.cwd !== "") lines.push(`- ${t("export.metaCwd")}: \`${meta.cwd}\``);
			lines.push(`- ${t("export.metaExported")}: ${meta.exportedAt}`);
			lines.push(`- ${t("export.metaMessages")}: ${messages.length}`, "");
			for (const message of messages) {
				const time = formatTime(message.time);
				lines.push(`## ${t(EXPORT_ROLE_KEYS[message.role] ?? "export.roleAssistant")}${time === "" ? "" : ` · ${time}`}`, "");
				lines.push(message.text, "");
			}
			return `${lines.join("\n").trimEnd()}\n`;
		}

		/**
		 * Render the conversation as a self-contained HTML document.
		 *
		 * The shape is the point: this is a chat, not a report. Every message is one row — the user on the right in a
		 * filled bubble, the agent on the left in a bordered one — and each row carries its own time and copy button.
		 * Nothing external is referenced (no font, no image, no script source), the colour scheme follows
		 * `prefers-color-scheme`, and the copy button is the only script in the file: it degrades to a hidden
		 * textarea plus `execCommand` on `file://`, where `navigator.clipboard` may be unavailable.
		 *
		 * @param messages - from `recordsToMessages`.
		 * @param meta - `{ title, sessionId, cwd, exportedAt }`.
		 * @param t - string function.
		 * @returns the document.
		 */
		function historyToHtml(messages, meta, t) {
			const chips = [`<span>${escapeHtml(t("export.metaSession"))}: <code>${escapeHtml(meta.sessionId)}</code></span>`];
			if (typeof meta.cwd === "string" && meta.cwd !== "") chips.push(`<span>${escapeHtml(t("export.metaCwd"))}: <code>${escapeHtml(meta.cwd)}</code></span>`);
			chips.push(`<span>${escapeHtml(t("export.metaExported"))}: ${escapeHtml(meta.exportedAt)}</span>`);
			chips.push(`<span>${escapeHtml(t("export.metaMessages"))}: ${messages.length}</span>`);
			const rows = messages.map((message) => {
				const user = message.role === "user";
				const time = formatTime(message.time);
				return `<div class="row ${user ? "user" : "assistant"}">` +
					`<div class="avatar">${escapeHtml(user ? t("export.avatarUser") : t("export.avatarAssistant"))}</div>` +
					`<div class="column"><div class="bubble">${escapeHtml(message.text)}</div>` +
					`<div class="line"><span>${escapeHtml(time)}</span>` +
					`<button class="copy" type="button" data-label="${escapeHtml(t("export.copyLabel"))}" data-done="${escapeHtml(t("export.copiedLabel"))}">${escapeHtml(t("export.copyLabel"))}</button>` +
					`</div></div></div>`;
			});
			const script = `<script>
(function () {
  function mark(button) {
    button.textContent = button.getAttribute("data-done");
    setTimeout(function () { button.textContent = button.getAttribute("data-label"); }, 1500);
  }
  function fallback(text, button) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "readonly");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); mark(button); } catch (error) {}
    area.remove();
  }
  function copy(button) {
    var column = button.closest(".column");
    var bubble = column === null ? null : column.querySelector(".bubble");
    var text = bubble === null ? "" : bubble.textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { mark(button); }, function () { fallback(text, button); });
      return;
    }
    fallback(text, button);
  }
  var buttons = document.querySelectorAll(".copy");
  for (var index = 0; index < buttons.length; index += 1) {
    buttons[index].addEventListener("click", function () { copy(this); });
  }
})();
</script>`;
			return [
				"<!doctype html>",
				'<html lang="en">',
				"<head>",
				'<meta charset="utf-8">',
				'<meta name="viewport" content="width=device-width,initial-scale=1">',
				`<title>${escapeHtml(meta.title)}</title>`,
				`<style>${EXPORT_CHAT_CSS}</style>`,
				"</head>",
				"<body>",
				'<div class="wrap">',
				"<header>",
				`<h1>${escapeHtml(meta.title)}</h1>`,
				`<div class="meta">${chips.join("")}</div>`,
				"</header>",
				rows.join("\n"),
				"</div>",
				script,
				"</body>",
				"</html>",
				""
			].join("\n");
		}

		/**
		 * Print one exported document through the browser's own print dialog — the only PDF route a client-side
		 * plugin has, because the platform seed package list holds no PDF library.
		 *
		 * A hidden same-origin iframe is used instead of `window.open`: a popup gets blocked, and printing a dialog
		 * the user never sees looks like a no-op.
		 *
		 * @param html - the document to print.
		 */
		function printHtml(html) {
			const frame = document.createElement("iframe");
			frame.setAttribute("aria-hidden", "true");
			frame.style.position = "fixed";
			frame.style.right = "0";
			frame.style.bottom = "0";
			frame.style.width = "0";
			frame.style.height = "0";
			frame.style.border = "0";
			document.body.appendChild(frame);
			const view = frame.contentWindow;
			if (view === null || view === void 0) {
				frame.remove();
				return;
			}
			view.document.open();
			view.document.write(html);
			view.document.close();
			const cleanup = () => frame.remove();
			/* The frame must outlive the dialog: removing it earlier cancels the print on some engines. */
			view.addEventListener("afterprint", cleanup, { once: true });
			setTimeout(cleanup, 60000);
			view.focus();
			view.print();
		}

		/**
		 * Read every durable event of one session through the kernel Remote.
		 *
		 * `session/page` needs a cut (`throughSeq`) and refuses to guess one, so the cut comes from
		 * `session/projections` — the same sequence space, so the value is usable as-is. Pages are read backwards
		 * from the cut and put back in log order; a repeated boundary event is dropped by `seq`.
		 *
		 * @param sessionId - the session to read.
		 * @returns `{ ok, records, message }`.
		 */
		async function readSessionHistory(sessionId) {
			if (sessionRemote === void 0) return { ok: false, records: [], message: "" };
			const cut = await callHost(() => sessionRemote.projections({ sessionId }));
			if (!cut.ok) return { ok: false, records: [], message: cut.message };
			const asOfSeq = cut.value?.asOfSeq;
			if (typeof asOfSeq !== "number") return { ok: false, records: [], message: "" };
			const pages = [];
			let beforeSeq;
			for (let index = 0; index < EXPORT_MAX_PAGES; index += 1) {
				const request = {
					address: { kind: "session", sessionId },
					throughSeq: asOfSeq,
					maxMessages: EXPORT_PAGE_MESSAGES
				};
				if (beforeSeq !== void 0) request.beforeSeq = beforeSeq;
				const page = await callHost(() => sessionRemote.page(request));
				if (!page.ok) return { ok: false, records: [], message: page.message };
				const records = Array.isArray(page.value?.records) ? page.value.records : [];
				if (records.length === 0) break;
				pages.push(records);
				if (page.value?.hasMore !== true) break;
				const first = records.find((record) => typeof record?.event?.seq === "number");
				if (first === void 0) break;
				beforeSeq = first.event.seq;
			}
			const records = pages.reverse().flat();
			records.sort((left, right) => (left?.event?.seq ?? 0) - (right?.event?.seq ?? 0));
			return { ok: true, records, message: "" };
		}

		/** Failure reason: reuse what the host reported, otherwise fall back to the "service is not ready" string. */
		function reasonOfExport(message, t) {
			return message === "" ? t("export.unavailable") : message;
		}

		/**
		 * Ask the kernel's directory picker for a folder.
		 *
		 * The picker is a first-party Remote namespace of its own, and a trimmed install may not mount it — then the
		 * caller says so instead of pretending. Cancelling is not a failure: it answers undefined, and the previous
		 * choice stands.
		 *
		 * @param t - string function.
		 * @returns the chosen folder, or undefined when the user cancelled.
		 */
		async function pickDirectory(t) {
			if (directoryPickerRemote === void 0 && pluginCtx !== void 0) {
				await mountRemote(pluginCtx);
				directoryPickerRemote = pluginCtx.get("remote.directoryPicker");
			}
			if (directoryPickerRemote === void 0 || typeof directoryPickerRemote.pick !== "function") throw new Error(t("export.pickerUnavailable"));
			const call = await callHost(() => directoryPickerRemote.pick());
			if (!call.ok) throw new Error(reasonOfExport(call.message, t));
			const picked = call.value;
			return typeof picked === "string" && picked !== "" ? picked : void 0;
		}

		/** Fill the export dialog's destination from the picker. */
		async function chooseExportDirectory() {
			const request = exportRequest;
			if (request === null || request.busy === true) return;
			const t = request.t;
			try {
				const picked = await pickDirectory(t);
				if (picked !== void 0) patchExportRequest({ directory: picked, error: "" });
			} catch (reason) {
				patchExportRequest({ error: reason instanceof Error ? reason.message : String(reason) });
			}
		}

		/**
		 * Render one set of messages and hand it to one outlet — the single implementation behind both surfaces
		 * (the dialog and the in-panel selection mode).
		 *
		 * @param outlet - `copy`, `md`, `html`, or `print`.
		 * @param sessionId - the session the messages came from.
		 * @param title - the session title used for the document heading and the file name.
		 * @param t - string function.
		 * @param messages - the `{ seq, role, time, text }` messages to export.
		 * @param directory - the folder for a written file (`""` means the host default).
		 * @returns `{ kind, messages, characters, path }`, where kind is `copy`, `print`, or `file`.
		 * @throws when the outlet failed (the caller decides where to show the reason).
		 */
		async function performExport(outlet, sessionId, title, t, messages, directory) {
			const meta = {
				title: typeof title === "string" && title.trim() !== "" ? title.trim() : sessionId,
				sessionId,
				cwd: sessionRowValue(sessionId, "cwd"),
				exportedAt: formatTime(Date.now())
			};
			if (outlet === "copy") {
				const markdown = historyToMarkdown(messages, meta, t);
				await primitives.writeClipboard(markdown);
				return { kind: "copy", messages: messages.length, characters: markdown.length, path: "" };
			}
			if (outlet === "print") {
				printHtml(historyToHtml(messages, meta, t));
				return { kind: "print", messages: messages.length, characters: 0, path: "" };
			}
			if (sessionMenuRemote === void 0 && pluginCtx !== void 0) await mountRemote(pluginCtx);
			const content = outlet === "html" ? historyToHtml(messages, meta, t) : historyToMarkdown(messages, meta, t);
			const fileName = `${exportBaseName(meta.title, sessionId, Date.now())}.${outlet === "html" ? "html" : "md"}`;
			const written = await callHost(() => sessionMenuRemote.writeExportFile(directory, fileName, content));
			if (!written.ok) throw new Error(reasonOfExport(written.message, t));
			const value = written.value;
			if (value === null || typeof value !== "object" || value.ok !== true) throw new Error(reasonOfExport(businessFailure(value, t), t));
			return { kind: "file", messages: messages.length, characters: content.length, path: typeof value.path === "string" ? value.path : "" };
		}

		/**
		 * Run the export the dialog is holding: render the ticked messages and hand them to the chosen outlet.
		 *
		 * The dialog stays open on failure and shows the reason — the selection is the expensive part of this flow,
		 * and throwing it away because a folder was not writable would be rude. Every success closes it first, so the
		 * overlay that reports the outcome is the only thing left on screen.
		 */
		async function runExportRequest() {
			const request = exportRequest;
			if (request === null || request.busy === true || request.phase !== "ready") return;
			const t = request.t;
			const messages = request.messages.filter((message) => request.selected.has(message.seq));
			if (messages.length === 0) {
				patchExportRequest({ error: t("export.noneSelected") });
				return;
			}
			patchExportRequest({ busy: true, error: "" });
			try {
				const outcome = await performExport(request.outlet, request.sessionId, request.title, t, messages, request.directory);
				closeExportRequest();
				if (outcome.kind !== "print") publishExportResult(outcome);
			} catch (reason) {
				patchExportRequest({ busy: false, error: reason instanceof Error ? reason.message : String(reason) });
			}
		}

		/**
		 * Read one field of a session row outside React (the export document lists the working directory, and the
		 * export runs from a click handler, not from a render).
		 *
		 * @param sessionId - the session.
		 * @param field - the row field to read.
		 * @returns the value, or `undefined` when the row or the field is absent.
		 */
		function sessionRowValue(sessionId, field) {
			const row = sessionsList?.getSnapshot()?.byId?.[sessionId];
			return row === void 0 || row === null ? void 0 : row[field];
		}

		/** Menu item: export (submenu: select in the conversation / copy as Markdown / export .md / export HTML / print). */
		function ExportSubmenuMenuItem({ sessionId, displayTitle, useMenuOpenState, t }) {
			const enabled = useItems().export !== false;
			if (!enabled) return null;
			const title = typeof displayTitle === "string" && displayTitle.trim() !== "" ? displayTitle : sessionId;
			const items = [{
				key: "panel",
				label: t("menu.exportPanel"),
				icon: h(primitives.IconCheckOutlineRegular),
				run: () => {
					enterSelectionMode(sessionId, t);
				}
			}, {
				key: "copy",
				label: t("menu.exportCopyMarkdown"),
				icon: h(primitives.IconCopyOutlineRegular),
				run: () => {
					void openExportPicker("copy", sessionId, title, t);
				}
			}, {
				key: "md",
				label: t("menu.exportMarkdown"),
				icon: h(primitives.IconBrowseOutlineRegular),
				run: () => {
					void openExportPicker("md", sessionId, title, t);
				}
			}, {
				key: "html",
				label: t("menu.exportHtml"),
				icon: h(primitives.IconBrowseOutlineRegular),
				run: () => {
					void openExportPicker("html", sessionId, title, t);
				}
			}, {
				key: "print",
				label: t("menu.exportPrint"),
				icon: h(primitives.IconRightUpOutlineRegular),
				run: () => {
					void openExportPicker("print", sessionId, title, t);
				}
			}];
			return h(Fragment, null,
				h(MenuSeparator),
				h(SubmenuMenuItem, {
					icon: h(primitives.IconBrowseOutlineRegular),
					label: t("menu.exportGroup"),
					items,
					useMenuOpenState
				}));
		}

		/**
		 * Overlay dialog reporting one finished export: the path for a written file (with "Reveal in file manager"),
		 * or the message count for a clipboard copy. Mounted on `shell.overlay` because the menu that started it is
		 * closed by the time it lands.
		 */
		function ExportResultDialog({ t }) {
			const result = React.useSyncExternalStore(subscribeExportResult, readExportResult, readExportResult);
			if (result === null) return null;
			const reveal = result.path === "" ? null : () => {
				const path = result.path;
				void (async () => {
					if (sessionMenuRemote === void 0 && pluginCtx !== void 0) await mountRemote(pluginCtx);
					const call = await callHost(() => sessionMenuRemote.revealPath(path));
					const failure = call.ok ? businessFailure(call.value, t) : reasonOfExport(call.message, t);
					if (failure !== "") showOpenFailure(t("export.failedWith", { message: failure }));
					dismissExportResult();
				})();
			};
			return h(primitives.Modal, {
				open: true,
				onClose: dismissExportResult,
				closeLabel: t("close"),
				title: result.kind === "copy" ? t("export.copiedTitle") : t("export.doneTitle"),
				description: result.kind === "copy"
					? t("export.copiedDesc", { messages: result.messages, characters: result.characters })
					: t("export.doneDesc", { path: result.path, messages: result.messages }),
				footer: h(Fragment, null,
					reveal === null ? null : h(primitives.Button, {
						variant: "outline",
						onClick: reveal
					}, t(REVEAL_LABEL_KEYS[hostPlatform] ?? "menu.reveal")),
					h(primitives.Button, {
						variant: "outline",
						onClick: dismissExportResult
					}, t("close")))
			});
		}

		/**
		 * The export dialog: choose what to export, choose where it goes, then run it.
		 *
		 * The body is the conversation itself, one row per message with its own checkbox, because that is the only
		 * honest preview of what the file will contain — the renderers and the list share `recordsToMessages`, so a
		 * row the user can see is a message the export can hold. Ranges are shortcuts over the same rows, never a
		 * second source of truth.
		 */
		function SessionExportPickerDialog({ t }) {
			const request = React.useSyncExternalStore(subscribeExportRequest, readExportRequest, readExportRequest);
			if (request === null) return null;
			const ready = request.phase === "ready";
			const folderNeeded = request.outlet === "md" || request.outlet === "html";
			const confirmLabel = request.outlet === "copy" ? t("export.actionCopy") : request.outlet === "print" ? t("export.actionPrint") : t("export.actionSave");
			const rangeButton = (key, count, id) => h("button", {
				type: "button",
				key: id,
				className: "dsm-export-range",
				disabled: request.busy,
				onClick: () => applyExportRange(count)
			}, t(key));
			const formatButton = (key, outlet) => h("button", {
				type: "button",
				key,
				className: `dsm-export-format${request.outlet === outlet ? " dsm-export-format-on" : ""}`,
				disabled: request.busy,
				onClick: () => {
					patchExportRequest({ outlet, error: "" });
				}
			}, t(key));
			const row = (message) => {
				const checked = request.selected.has(message.seq);
				return h("label", {
					key: message.seq,
					className: `dsm-export-row${message.role === "user" ? " dsm-export-row-user" : ""}${checked ? "" : " dsm-export-row-off"}`
				},
					h("input", {
						type: "checkbox",
						className: "dsm-export-check",
						checked,
						disabled: request.busy,
						onChange: () => toggleExportMessage(message.seq)
					}),
					h("span", { className: "dsm-export-col" },
						h("span", { className: "dsm-export-meta" },
							h("span", { className: "dsm-export-role" }, t(EXPORT_ROLE_KEYS[message.role] ?? "export.roleAssistant")),
							h("span", null, formatTime(message.time))),
						h("span", { className: "dsm-export-text" }, message.text)));
			};
			return h(primitives.Modal, {
				open: true,
				onClose: closeExportRequest,
				closeLabel: t("close"),
				className: "dsm-export-modal",
				contentClassName: "dsm-export-content",
				title: t("export.title"),
				description: ready ? t("export.selected", { selected: request.selected.size, total: request.messages.length }) : t("export.loading"),
				footer: h(Fragment, null,
					h(primitives.Button, { variant: "outline", disabled: request.busy, onClick: closeExportRequest }, t("delete.cancel")),
					h(primitives.Button, {
						variant: "outline",
						disabled: request.busy || !ready || request.selected.size === 0,
						onClick: () => {
							void runExportRequest();
						}
					}, confirmLabel)),
				children: [
					request.phase === "loading" && h("div", { className: "dsm-status-text", role: "status", key: "loading" }, t("export.loading")),
					request.phase === "error" && h("div", { className: "dsm-error-text", role: "alert", key: "failed" }, request.error),
					ready && h("div", { className: "dsm-export-range-row", key: "range" },
						rangeButton("export.rangeAll", -1, "all"),
						rangeButton("export.range10", 10, "10"),
						rangeButton("export.range30", 30, "30"),
						rangeButton("export.range50", 50, "50"),
						rangeButton("export.rangeNone", 0, "none")),
					ready && h("div", { className: "dsm-export-list", key: "list" }, request.messages.map(row)),
					ready && folderNeeded && h("div", { className: "dsm-export-line", key: "dest" },
						h("span", { className: "dsm-export-line-label" }, t("export.destination")),
						h("span", { className: "dsm-export-path", title: request.directory }, request.directory === "" ? t("export.destinationDefault") : request.directory),
						h("button", {
							type: "button",
							className: "dsm-export-range",
							disabled: request.busy,
							onClick: () => {
								void chooseExportDirectory();
							}
						}, t("export.chooseFolder"))),
					ready && h("div", { className: "dsm-export-line", key: "format" },
						h("span", { className: "dsm-export-line-label" }, t("export.format")),
						formatButton("menu.exportCopyMarkdown", "copy"),
						formatButton("menu.exportMarkdown", "md"),
						formatButton("menu.exportHtml", "html"),
						formatButton("menu.exportPrint", "print")),
					ready && request.error !== "" && h("div", { className: "dsm-error-text", role: "alert", key: "error" }, request.error)
				]
			});
		}
		// #endregion

		// #region Message selection mode
		/**
		 * Selection mode turns the conversation itself into the picker: every message row grows a checkbox, a bar
		 * floats over the transcript with the count, the range shortcuts and the four outlets, and Esc leaves.
		 *
		 * The chat flow has no per-message seat a checkbox could be registered into — `conversation.chat.node` is a
		 * keyed seat with replacement semantics, so hosting a control there means redrawing the bubble (see
		 * research/R4-message-export.md §A1/A4). The row element itself therefore carries the checkbox, anchored on
		 * the attributes ui-chat renders explicitly instead of on a hashed CSS-module class name.
		 *
		 * The mode only exists while it is on: the observer, the checkboxes and the bar all come and go with
		 * `selectionMode.active`, so the transcript a reader does not export from is the platform's own.
		 */
		const CHAT_ROW_SELECTOR = "[data-chat-flow-kind]";
		const ROW_FLOW_KEY_ATTR = "data-chat-flow-key";
		const ROW_NODE_KEY_ATTR = "data-chat-node-key";
		const ROW_KIND_ATTR = "data-chat-flow-kind";
		/** Present (as `true`) on a row the collapsed process group keeps out of sight. */
		const ROW_HIDDEN_ATTR = "data-turn-process-hidden";
		/** Set on a row this plugin has augmented; the stylesheet hangs the checkbox gutter off it. */
		const ROW_MARK_ATTR = "data-session-menu-selectable";
		const ROW_CHECKBOX_ATTR = "data-session-menu-checkbox";

		/**
		 * Row kind → export role family. Only the two kinds that carry正文 get a checkbox, because the document
		 * holds the conversation and nothing else (see the export notes in DESIGN.md): a tick on a tool row would
		 * promise a line that never appears.
		 *
		 * Every other conversation row (tool-call, steering, turn-process, turn-tail, model-retry, turn-error, …)
		 * still gets the gutter mark, so the bubbles keep one left edge while the mode is on.
		 */
		const ROW_FLOW_FAMILIES = {
			user: "user",
			"assistant-step": "assistant"
		};

		/** Durable event type → the same families, for the DOM-order fallback below. */
		const EVENT_FLOW_FAMILIES = {
			"user/message": "user",
			"assistant/message": "assistant"
		};

		/** The four outlets of one export, in the same order the session menu lists them. */
		const SELECTION_OUTLETS = [
			["copy", "menu.exportCopyMarkdown"],
			["md", "menu.exportMarkdown"],
			["html", "menu.exportHtml"],
			["print", "menu.exportPrint"]
		];

		/**
		 * Whether the picker is armed: `{ active, sessionId, total, outlet, directory, busy, error }`.
		 *
		 * `total` is how many tickable rows are on screen, published by the installer because it is the only place
		 * that sees the transcript. Replaced wholesale rather than mutated, for `useSyncExternalStore`.
		 */
		let selectionMode = {
			active: false,
			sessionId: void 0,
			total: 0,
			outlet: "copy",
			directory: "",
			busy: false,
			error: ""
		};
		const selectionModeListeners = new Set();

		function subscribeSelectionMode(listener) {
			selectionModeListeners.add(listener);
			return () => {
				selectionModeListeners.delete(listener);
			};
		}

		function readSelectionMode() {
			return selectionMode;
		}

		function publishSelectionMode() {
			for (const listener of [...selectionModeListeners]) listener();
		}

		/** Replace part of the mode state; every listener wakes once. */
		function patchSelectionMode(patch) {
			selectionMode = { ...selectionMode, ...patch };
			publishSelectionMode();
		}

		/** React subscription hook that reads the current mode state. */
		function useSelectionMode() {
			return React.useSyncExternalStore(subscribeSelectionMode, readSelectionMode, readSelectionMode);
		}

		/**
		 * The ticked rows, owned by one session: `{ sessionId, keys }`.
		 *
		 * Keys are the engine-owned `data-chat-node-key` values, which survive re-renders, folds and paging, so a
		 * tick comes back when its row is mounted again. The object is replaced rather than mutated because the bar
		 * reads it through `useSyncExternalStore`, which compares snapshots by identity.
		 */
		let selection = { sessionId: void 0, keys: new Set() };
		const selectionListeners = new Set();

		function subscribeSelection(listener) {
			selectionListeners.add(listener);
			return () => {
				selectionListeners.delete(listener);
			};
		}

		function readSelection() {
			return selection;
		}

		function publishSelection() {
			for (const listener of [...selectionListeners]) listener();
		}

		/** React subscription hook that reads the current selection. */
		function useSelection() {
			return React.useSyncExternalStore(subscribeSelection, readSelection, readSelection);
		}

		/**
		 * Point the selection at one session, dropping every tick when the main view moved to another one: a node
		 * key means nothing outside the session it was ticked in, and the transcript on screen is that session's.
		 *
		 * @param sessionId - the main view session, undefined when no session is open.
		 * @returns whether the owner changed (the caller drops the now-stale checkboxes on true).
		 */
		function ownSelection(sessionId) {
			if (selection.sessionId === sessionId) return false;
			selection = { sessionId, keys: new Set() };
			publishSelection();
			return true;
		}

		/**
		 * Tick or untick one row.
		 *
		 * The session is the one the checkbox was mounted for, not the one on screen at click time: both are the
		 * same in normal use, and where they differ (a click landing across a session switch) the tick belongs to
		 * the transcript the user actually saw, never to the session that replaced it.
		 *
		 * @param sessionId - the session whose transcript the row belongs to.
		 * @param key - the row's `data-chat-node-key`.
		 */
		function toggleSelectedKey(sessionId, key) {
			if (typeof key !== "string" || key === "") return;
			if (sessionId === void 0 || sessionId !== selection.sessionId) return;
			const keys = new Set(selection.keys);
			if (keys.has(key)) keys.delete(key);
			else keys.add(key);
			selection = { sessionId, keys };
			publishSelection();
		}

		/** Drop every tick, keeping the owner (clearing is not a session switch). */
		function clearSelection() {
			if (selection.keys.size === 0) return;
			selection = { sessionId: selection.sessionId, keys: new Set() };
			publishSelection();
		}

		/** Replace the ticked set in one step (the range shortcuts); the owner is the mode's session. */
		function setSelectedKeys(keys) {
			const sessionId = selectionMode.sessionId ?? selection.sessionId;
			if (sessionId === void 0) return;
			selection = { sessionId, keys: new Set(keys) };
			publishSelection();
			if (selectionMode.error !== "") patchSelectionMode({ error: "" });
		}

		/** Read one attribute; a node that cannot answer reads as absent. */
		function attrOf(node, name) {
			return typeof node?.getAttribute === "function" ? node.getAttribute(name) : null;
		}

		/** Whether a row is collapsed out of sight (a folded process member, or an upstream `hidden` node). */
		function rowIsHidden(row) {
			if (attrOf(row, ROW_HIDDEN_ATTR) !== null) return true;
			if (attrOf(row, "hidden") !== null) return true;
			return row.hidden === true;
		}

		/** The export family of a row, or undefined when the row stands for no message. */
		function rowFlowFamily(row) {
			const kind = attrOf(row, ROW_KIND_ATTR);
			return typeof kind === "string" && Object.hasOwn(ROW_FLOW_FAMILIES, kind) ? ROW_FLOW_FAMILIES[kind] : void 0;
		}

		/**
		 * Every transcript row in the document, in DOM order — which is log order.
		 *
		 * Rows of other panels never carry `data-chat-flow-kind`, and the app renders one transcript (the main
		 * view's), so this list is the main view session's rows.
		 *
		 * @returns the rows.
		 */
		function transcriptRows() {
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return [];
			try {
				return [...document.querySelectorAll(CHAT_ROW_SELECTOR)];
			} catch (_error) {
				return [];
			}
		}

		/** The rows a checkbox belongs on: they stand for one message and are not folded away. */
		function tickableRows() {
			const rows = [];
			for (const row of transcriptRows()) {
				const key = attrOf(row, ROW_NODE_KEY_ATTR);
				if (typeof key !== "string" || key === "" || rowFlowFamily(row) === void 0 || rowIsHidden(row)) continue;
				rows.push(row);
			}
			return rows;
		}

		/** Enter selection mode for one session; refuses when the transcript on screen is another session's. */
		function enterSelectionMode(sessionId, t) {
			if (typeof sessionId !== "string" || sessionId === "") return false;
			if (currentMainSessionId() !== sessionId) {
				showOpenFailure(t("select.notOpen"));
				return false;
			}
			ownSelection(sessionId);
			selectionMode = { ...selectionMode, active: true, sessionId, outlet: "copy", directory: "", busy: false, error: "" };
			publishSelectionMode();
			return true;
		}

		/** Leave selection mode, dropping every tick with it. */
		function exitSelectionMode() {
			if (selectionMode.active !== true) return;
			selectionMode = { ...selectionMode, active: false, sessionId: void 0, total: 0, busy: false, error: "" };
			publishSelectionMode();
			clearSelection();
		}

		/** Select every message currently mounted (the loaded transcript; older pages were never rendered). */
		function selectAllRows() {
			setSelectedKeys(tickableRows().map((row) => attrOf(row, ROW_NODE_KEY_ATTR)));
		}

		/** Drop every tick without leaving the mode. */
		function selectNoRows() {
			setSelectedKeys([]);
		}

		/**
		 * The transcript's scroll container: the nearest ancestor of a row that scrolls vertically.
		 *
		 * ui-chat carries no attribute that names the scroller on every kernel version, so this asks the computed
		 * style instead of guessing a class name.
		 *
		 * @returns the element, or null when the rows or the styles are not available.
		 */
		function transcriptScroller() {
			const rows = transcriptRows();
			if (rows.length === 0) return null;
			if (typeof getComputedStyle !== "function") return null;
			let node = rows[0].parentElement ?? null;
			while (node !== null && node !== void 0) {
				let overflow = "";
				try {
					overflow = getComputedStyle(node)?.overflowY ?? "";
				} catch (_error) {
					overflow = "";
				}
				if (overflow === "auto" || overflow === "scroll" || overflow === "overlay") return node;
				if (node === document.body) break;
				node = node.parentElement ?? null;
			}
			return null;
		}

		/**
		 * Select everything from the top of the transcript down to the bottom of the visible area.
		 *
		 * With no scroller to measure against it selects what is loaded, which is the same answer whenever nothing
		 * is scrolled — and the mode's only other option would be refusing to do anything.
		 */
		function selectThroughViewport() {
			const rows = tickableRows();
			const scroller = transcriptScroller();
			if (rows.length === 0) return;
			const box = scroller === null || typeof scroller.getBoundingClientRect !== "function" ? null : scroller.getBoundingClientRect();
			const bottom = box !== null && typeof box?.bottom === "number" ? box.bottom : Number.POSITIVE_INFINITY;
			const keys = [];
			for (const row of rows) {
				const rect = typeof row.getBoundingClientRect === "function" ? row.getBoundingClientRect() : null;
				const top = rect !== null && typeof rect?.top === "number" ? rect.top : Number.NEGATIVE_INFINITY;
				if (top > bottom) break;
				keys.push(attrOf(row, ROW_NODE_KEY_ATTR));
			}
			setSelectedKeys(keys);
		}

		/**
		 * Mount one checkbox on every selectable row of the main view session, but only while the mode is armed.
		 *
		 * Same observer-and-rAF shape as `installHeaderButton`, with one difference that matters: rows are keyed by
		 * their own node key, so a re-render, a fold or a page of new rows costs a check per row instead of a
		 * re-scan of the transcript. Hidden rows and rows that stand for no message are skipped — a tick on a row
		 * the user cannot see would export something they never chose.
		 *
		 * @param ctx - the client plugin context (used to read the row label).
		 * @returns a cleanup function that removes every checkbox, drops the row marks and disconnects the observer.
		 */
		function installSelectionControls(ctx) {
			if (typeof document === "undefined" || document.body === void 0 || document.body === null) return () => {};
			const bound = typeof ctx.locale?.bind === "function" ? ctx.locale.bind(NS) : null;
			const labelOf = () => (bound === null ? "Select message" : bound("select.toggle"));
			/** Row identity → its checkbox. A node can be laid out as several group rows, so the key is the row's own flow key. */
			const boxes = new Map();
			/** Rows carrying the gutter mark, so the transcript keeps one left edge whether or not a row is tickable. */
			const marked = new Set();
			let observer = null;
			let frame = 0;
			let watching = false;

			const unmount = (identity) => {
				const box = boxes.get(identity);
				if (box === void 0) return;
				boxes.delete(identity);
				box.remove();
			};
			const unmountAll = () => {
				for (const identity of [...boxes.keys()]) unmount(identity);
				for (const row of [...marked]) {
					if (typeof row.removeAttribute === "function") row.removeAttribute(ROW_MARK_ATTR);
					marked.delete(row);
				}
			};
			const mount = (row, identity, key, sessionId) => {
				const box = document.createElement("input");
				box.type = "checkbox";
				box.className = "dsm-row-check";
				box.setAttribute(ROW_CHECKBOX_ATTR, "");
				box.setAttribute("aria-label", labelOf());
				box.checked = selection.keys.has(key);
				box.addEventListener("click", (event) => {
					/* The row may carry its own click handlers (open the session, fold the turn): a tick must not trigger them. */
					event.stopPropagation();
					toggleSelectedKey(sessionId, key);
				});
				row.appendChild(box);
				boxes.set(identity, box);
			};
			const sync = () => {
				const mode = selectionMode;
				if (mode.active !== true) return;
				const sessionId = currentMainSessionId();
				if (sessionId === void 0 || sessionId !== mode.sessionId) {
					/* The transcript on screen is no longer the one these checkboxes belong to. */
					exitSelectionMode();
					return;
				}
				const live = new Set();
				const keys = new Set();
				for (const row of tickableRows()) {
					const key = attrOf(row, ROW_NODE_KEY_ATTR);
					keys.add(key);
					const identity = attrOf(row, ROW_FLOW_KEY_ATTR) ?? key;
					live.add(identity);
					const box = boxes.get(identity);
					if (box === void 0 || box.parentNode !== row) {
						/* A row that came back (fold, page, display mode) is a new element; the box follows it. */
						unmount(identity);
						mount(row, identity, key, mode.sessionId);
						continue;
					}
					/* The shared selection can change under a row that stayed in place. */
					box.checked = selection.keys.has(key);
				}
				for (const identity of [...boxes.keys()]) if (!live.has(identity)) unmount(identity);
				/* The gutter belongs to every conversation row, tickable or not; prune the ones that left the DOM. */
				const present = new Set(transcriptRows());
				for (const row of [...marked]) {
					if (present.has(row)) continue;
					if (typeof row.removeAttribute === "function") row.removeAttribute(ROW_MARK_ATTR);
					marked.delete(row);
				}
				for (const row of present) {
					if (rowIsHidden(row) || marked.has(row)) continue;
					row.setAttribute(ROW_MARK_ATTR, "");
					marked.add(row);
				}
				if (mode.total !== keys.size) patchSelectionMode({ total: keys.size });
			};
			/** The transcript changes on every frame while output streams, so only changes that can affect a row are worth syncing. */
			const relevant = (records) => {
				for (const record of records) {
					if (attrOf(record.target, ROW_CHECKBOX_ATTR) !== null) continue;
					const nodes = [...(record.addedNodes ?? []), ...(record.removedNodes ?? [])];
					for (const node of nodes) {
						if (node === null || node === void 0 || node.nodeType !== 1) continue;
						if (attrOf(node, ROW_CHECKBOX_ATTR) !== null) continue;
						if (attrOf(node, ROW_NODE_KEY_ATTR) !== null) return true;
						if (typeof node.querySelector === "function" && node.querySelector(CHAT_ROW_SELECTOR) !== null) return true;
					}
				}
				return false;
			};
			const schedule = () => {
				if (typeof requestAnimationFrame !== "function") {
					sync();
					return;
				}
				if (frame !== 0) return;
				frame = requestAnimationFrame(() => {
					frame = 0;
					sync();
				});
			};
			const start = () => {
				if (watching) return;
				watching = true;
				if (typeof MutationObserver === "function") {
					observer = new MutationObserver((records) => {
						if (relevant(records)) schedule();
					});
					observer.observe(document.body, { childList: true, subtree: true });
				}
				sync();
			};
			const stop = () => {
				watching = false;
				if (observer !== null) {
					observer.disconnect();
					observer = null;
				}
				unmountAll();
			};
			const unsubscribeMode = subscribeSelectionMode(() => {
				if (selectionMode.active === true) start();
				else stop();
				schedule();
			});
			const unsubscribeSelection = subscribeSelection(schedule);
			/* The session list pushes on every change, a main view switch included, which is the one case the
			   transcript's own mutations can miss (nothing is removed if the rows happen to be reused). */
			const unsubscribeSessions = sessionsList !== void 0 && typeof sessionsList.subscribe === "function" ? sessionsList.subscribe(schedule) : null;
			if (selectionMode.active === true) start();
			return () => {
				if (typeof unsubscribeSessions === "function") unsubscribeSessions();
				unsubscribeSelection();
				unsubscribeMode();
				if (frame !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
				stop();
			};
		}

		/**
		 * Keep only the records the user ticked.
		 *
		 * This is the whole of the selection-mode difference: the renderers and the outlets are handed the same
		 * records the dialog path gets, just fewer of them.
		 *
		 * @param records - `session/page` records, as `readSessionHistory` returns them.
		 * @param seqs - the durable seq values to keep.
		 * @returns the kept records.
		 */
		function filterRecordsToSelection(records, seqs) {
			if (seqs === void 0 || typeof seqs.has !== "function" || seqs.size === 0) return [];
			return records.filter((record) => typeof record?.event?.seq === "number" && seqs.has(record.event.seq));
		}

		/**
		 * Read the durable event seq off one resolved chat node.
		 *
		 * For the kinds whose node is created straight from an event, `anchorSeq` *is* that event's seq: `user` and
		 * `steering` come from one `user/message`, `tool-call` from one `tool/call`.
		 *
		 * `assistant-step` is the exception, and it is why this is a function instead of a field read: that node is
		 * assembled from a whole step, and its anchor is the first *visible stream chunk* (`assistant/live-chunk`),
		 * which no export ever emits — filtering the log by it would drop the message instead of keeping it. The
		 * settled assistant message carries its own durable seq at `data.finalNode.seq` (finalNode *is* the
		 * `assistant/message` event), so that is what a ticked assistant row resolves to. A step that never settled
		 * has no durable message at all: returning nothing hands that row to the DOM fallback rather than guessing.
		 *
		 * @param node - a Chat target node from the conversation snapshot.
		 * @returns the durable seq, or undefined when the node does not stand for one.
		 */
		function nodeDurableSeq(node) {
			const settled = node?.data?.finalNode?.seq;
			if (node?.kind === "assistant-step") return typeof settled === "number" && Number.isFinite(settled) ? settled : void 0;
			const anchor = node?.anchorSeq;
			return typeof anchor === "number" && Number.isFinite(anchor) ? anchor : void 0;
		}

		/**
		 * Key → seq, route 1: the kernel's own conversation service.
		 *
		 * `uiConversation` is a plain Cordis service (`super(ctx, "uiConversation")`, no isolate in that bundle),
		 * `binding(sessionId)` hands back the session's conversation, and the `chat` target snapshot holds the very
		 * nodes the transcript renders. Each of those nodes stands for one durable event (see `nodeDurableSeq`),
		 * and that event seq is exactly what the export filters on.
		 *
		 * Everything is probed: the service is absent on an older kernel, `binding()` throws for a session that is
		 * not active, and the snapshot is empty before the chat view is built. Any of those returns what could be
		 * resolved — the caller falls back to the DOM route for the keys left over, instead of failing the export.
		 *
		 * @param sessionId - the session being exported.
		 * @param keys - the ticked node keys.
		 * @returns a key → seq map, possibly empty, never throwing.
		 */
		function resolveKeysViaService(sessionId, keys) {
			const resolved = new Map();
			try {
				const service = pluginCtx?.get?.("uiConversation");
				if (service === void 0 || service === null || typeof service.binding !== "function") return resolved;
				const nodes = service.binding(sessionId)?.target?.("chat")?.getSnapshot?.()?.nodes;
				if (nodes === void 0 || nodes === null) return resolved;
				for (const key of keys) {
					const node = typeof nodes.get === "function" ? nodes.get(key) : nodes.source?.(key)?.getSnapshot?.();
					const seq = nodeDurableSeq(node);
					if (seq !== void 0) resolved.set(key, seq);
				}
			} catch (_error) {
				/* An unreachable service is the documented fallback, not an error the user should ever see. */
			}
			return resolved;
		}

		/**
		 * Key → seq, route 2: pair rows with events by ordinal, per conversation family.
		 *
		 * DOM order is log order, and both sides skip what the other skips: a row exists for a node the kernel
		 * materialized, and only events that produce an export message take part (which is also what makes the
		 * hidden rows line up — a node with nothing to show is the one with no text to export). So the n-th
		 * tickable `user` row is the n-th `user/message` event, and likewise for assistants and tool calls.
		 *
		 * Deliberately an approximation: rows and events only cover what is loaded, and this route is here for the
		 * kernels where the service above cannot be reached. The export only ever drops records, so a drift shows
		 * up as a missing line, never as someone else's message.
		 *
		 * @param rows - transcript rows, in DOM order.
		 * @param records - the session history from `readSessionHistory`.
		 * @returns a key → seq map.
		 */
		function alignRowsToSeqs(rows, records) {
			const queues = { user: [], assistant: [] };
			for (const record of records) {
				if (record === null || typeof record !== "object" || record.type !== "event") continue;
				const event = record.event;
				if (event === null || typeof event !== "object" || typeof event.seq !== "number") continue;
				const family = Object.hasOwn(EVENT_FLOW_FAMILIES, event.type) ? EVENT_FLOW_FAMILIES[event.type] : void 0;
				if (family === void 0 || eventToExportMessage(event) === void 0) continue;
				queues[family].push(event.seq);
			}
			const cursors = { user: 0, assistant: 0 };
			const aligned = new Map();
			for (const row of rows) {
				if (rowIsHidden(row)) continue;
				const family = rowFlowFamily(row);
				const key = attrOf(row, ROW_NODE_KEY_ATTR);
				if (family === void 0 || typeof key !== "string" || key === "") continue;
				/* One node can be laid out as several group rows; it still stands for one event. */
				if (aligned.has(key)) continue;
				const seq = queues[family][cursors[family]];
				if (seq === void 0) continue;
				cursors[family] += 1;
				aligned.set(key, seq);
			}
			return aligned;
		}

		/**
		 * Resolve the ticked keys to durable seq values, preferring the service and falling back to the DOM.
		 *
		 * @param sessionId - the session being exported.
		 * @param keys - the ticked node keys.
		 * @param records - the history the caller already read, so the fallback does not read it a second time.
		 * @returns the seq values; never throws.
		 */
		function resolveSelectionSeqs(sessionId, keys, records) {
			const resolved = resolveKeysViaService(sessionId, keys);
			if (resolved.size < keys.size) {
				const aligned = alignRowsToSeqs(transcriptRows(), records);
				for (const key of keys) {
					if (resolved.has(key)) continue;
					const seq = aligned.get(key);
					if (seq !== void 0) resolved.set(key, seq);
				}
			}
			return new Set(resolved.values());
		}

		/** Fill the mode's destination from the picker (only the two file outlets need one). */
		async function chooseModeDirectory(t) {
			if (selectionMode.active !== true || selectionMode.busy === true) return;
			try {
				const picked = await pickDirectory(t);
				if (picked !== void 0) patchSelectionMode({ directory: picked, error: "" });
			} catch (reason) {
				patchSelectionMode({ error: reason instanceof Error ? reason.message : String(reason) });
			}
		}

		/**
		 * Export the ticked rows through the same four outlets the session menu offers.
		 *
		 * On success the mode closes first, so the outcome overlay is the only thing left on screen; on failure the
		 * bar keeps the ticks and shows the reason, because re-ticking them would be the expensive part.
		 *
		 * @param t - string function.
		 */
		async function runModeExport(t) {
			const mode = selectionMode;
			if (mode.active !== true || mode.busy === true) return;
			const sessionId = mode.sessionId;
			const keys = new Set(selection.keys);
			if (sessionId === void 0 || keys.size === 0) {
				patchSelectionMode({ error: t("select.nothing") });
				return;
			}
			patchSelectionMode({ busy: true, error: "" });
			try {
				const history = await readSessionHistory(sessionId);
				if (!history.ok) throw new Error(reasonOfExport(history.message, t));
				const seqs = resolveSelectionSeqs(sessionId, keys, history.records);
				if (seqs.size === 0) throw new Error(t("select.unresolved"));
				const messages = recordsToMessages(filterRecordsToSelection(history.records, seqs));
				if (messages.length === 0) throw new Error(t("export.empty"));
				const rowTitle = sessionRowValue(sessionId, "displayTitle");
				const title = typeof rowTitle === "string" && rowTitle.trim() !== "" ? rowTitle : sessionId;
				const outcome = await performExport(mode.outlet, sessionId, title, t, messages, mode.directory);
				exitSelectionMode();
				if (outcome.kind !== "print") publishExportResult(outcome);
			} catch (reason) {
				patchSelectionMode({ busy: false, error: reason instanceof Error ? reason.message : String(reason) });
			}
		}

		/**
		 * Floating bar for selection mode: what is ticked, the range shortcuts, the four outlets and the way out.
		 *
		 * Mounted on `shell.overlay` like the export result dialog — it has to outlive the menu that armed the mode,
		 * and it sits above the composer so the transcript stays readable while ticking.
		 */
		function SessionSelectionBar({ t }) {
			const mode = useSelectionMode();
			const current = useSelection();
			const active = mode.active === true;
			React.useEffect(() => {
				if (!active) return void 0;
				if (typeof window === "undefined" || typeof window.addEventListener !== "function") return void 0;
				const onKey = (event) => {
					if (event?.key === "Escape") exitSelectionMode();
				};
				window.addEventListener("keydown", onKey);
				return () => {
					if (typeof window.removeEventListener === "function") window.removeEventListener("keydown", onKey);
				};
			}, [active]);
			if (!active) return null;
			const count = current.keys.size;
			const total = mode.total === 0 ? count : mode.total;
			const chip = (label, onClick, title, key) => h("button", {
				type: "button",
				key,
				className: "dsm-export-range",
				title: title ?? label,
				disabled: mode.busy,
				onClick
			}, label);
			const formatButton = (key, outlet) => h("button", {
				type: "button",
				key: outlet,
				className: `dsm-export-format${mode.outlet === outlet ? " dsm-export-format-on" : ""}`,
				disabled: mode.busy,
				onClick: () => patchSelectionMode({ outlet, error: "" })
			}, t(key));
			const folderNeeded = mode.outlet === "md" || mode.outlet === "html";
			return h("div", {
				className: "dsm-selection-bar",
				role: "toolbar",
				"aria-label": t("select.mode")
			},
				h("span", { className: "dsm-selection-count" }, t("select.count", { n: count, total })),
				chip(t("select.all"), selectAllRows, t("select.allHint"), "all"),
				chip(t("select.none"), selectNoRows, t("select.none"), "none"),
				chip(t("select.through"), selectThroughViewport, t("select.throughHint"), "through"),
				h("span", { className: "dsm-selection-rule", "aria-hidden": "true" }),
				SELECTION_OUTLETS.map(([outlet, label]) => formatButton(label, outlet)),
				folderNeeded ? chip(mode.directory === "" ? t("export.chooseFolder") : mode.directory, () => {
					void chooseModeDirectory(t);
				}, mode.directory === "" ? t("export.destinationDefault") : mode.directory, "folder") : null,
				h(primitives.Button, {
					variant: "outline",
					disabled: mode.busy || count === 0,
					onClick: () => {
						void runModeExport(t);
					}
				}, h("span", { className: "dsm-selection-primary" }, t("select.export", { n: count }))),
				h(primitives.Button, {
					variant: "outline",
					onClick: exitSelectionMode
				}, t("select.cancel")),
				mode.error === "" ? null : h("div", { className: "dsm-selection-error", role: "alert" }, mode.error));
		}
		// #endregion

		// #region Host Remote
		/**
		 * Local codec stub: the host resolves this endpoint in source mode, and the client side only requires the shape
		 * `mode === "strict"`; the schema is never executed.
		 */
		function strictCodec(typeSymbol) {
			const schema = { parse: (value) => value };
			return { mode: "strict", typeSymbol, create: () => schema, schema };
		}

		const REMOTE_CONTRIBUTION = {
			package: PKG,
			descriptors: [{
				id: `${PKG}#${REMOTE_NS}/deleteSession`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "deleteSession",
				invocation: { kind: "direct" },
				parameters: [{
					name: "sessionId",
					wire: "sessionId",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/deleteSession:param:sessionId`)
				}],
				result: strictCodec(`${PKG}#${REMOTE_NS}/deleteSession:result`)
			}, {
				/* In source mode the wire parameter name is the host method's parameter name, so this must match index.js's `deleteSessions(sessionIds)` verbatim. */
				id: `${PKG}#${REMOTE_NS}/deleteSessions`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "deleteSessions",
				invocation: { kind: "direct" },
				parameters: [{
					name: "sessionIds",
					wire: "sessionIds",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/deleteSessions:param:sessionIds`)
				}],
				result: strictCodec(`${PKG}#${REMOTE_NS}/deleteSessions:result`)
			}, {
				/* Host platform (darwin / win32 / linux): decides what the "Reveal in Finder" string is called. No parameters. */
				id: `${PKG}#${REMOTE_NS}/hostPlatform`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "hostPlatform",
				invocation: { kind: "direct" },
				parameters: [],
				result: strictCodec(`${PKG}#${REMOTE_NS}/hostPlatform:result`)
			}, {
				/* The developer application list for "Open with": no parameters. */
				id: `${PKG}#${REMOTE_NS}/workspaceApplications`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "workspaceApplications",
				invocation: { kind: "direct" },
				parameters: [],
				result: strictCodec(`${PKG}#${REMOTE_NS}/workspaceApplications:result`)
			}, {
				/* Open a directory with the given application; the parameter names match index.js's `openWorkspaceWith(path, application)` verbatim. */
				id: `${PKG}#${REMOTE_NS}/openWorkspaceWith`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "openWorkspaceWith",
				invocation: { kind: "direct" },
				parameters: [{
					name: "path",
					wire: "path",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/openWorkspaceWith:param:path`)
				}, {
					name: "application",
					wire: "application",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/openWorkspaceWith:param:application`)
				}],
				result: strictCodec(`${PKG}#${REMOTE_NS}/openWorkspaceWith:result`)
			}, {
				/*
				 * Write one exported document; the parameter names match index.js's
				 * `writeExportFile(directory, fileName, content)` verbatim, in that order.
				 * The kernel client asserts the argument count against this list and then maps the values
				 * by position, so a missing entry here is an immediate "expected 2 argument(s), got 3".
				 */
				id: `${PKG}#${REMOTE_NS}/writeExportFile`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "writeExportFile",
				invocation: { kind: "direct" },
				parameters: [{
					name: "directory",
					wire: "directory",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/writeExportFile:param:directory`)
				}, {
					name: "fileName",
					wire: "fileName",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/writeExportFile:param:fileName`)
				}, {
					name: "content",
					wire: "content",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/writeExportFile:param:content`)
				}],
				result: strictCodec(`${PKG}#${REMOTE_NS}/writeExportFile:result`)
			}, {
				/* Reveal one already exported file in the file manager; the parameter name matches index.js's `revealPath(path)`. */
				id: `${PKG}#${REMOTE_NS}/revealPath`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "revealPath",
				invocation: { kind: "direct" },
				parameters: [{
					name: "path",
					wire: "path",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/revealPath:param:path`)
				}],
				result: strictCodec(`${PKG}#${REMOTE_NS}/revealPath:result`)
			}, {
				/* Relink stranded sessions into a project folder; the parameter names match index.js's `relinkSessions(sessionIds, targetPath)` verbatim. */
				id: `${PKG}#${REMOTE_NS}/relinkSessions`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "relinkSessions",
				invocation: { kind: "direct" },
				parameters: [{
					name: "sessionIds",
					wire: "sessionIds",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/relinkSessions:param:sessionIds`)
				}, {
					name: "targetPath",
					wire: "targetPath",
					source: "json",
					codec: strictCodec(`${PKG}#${REMOTE_NS}/relinkSessions:param:targetPath`)
				}],
				result: strictCodec(`${PKG}#${REMOTE_NS}/relinkSessions:result`)
			}]
		};

		/**
		 * Mount the Remote service and fetch the namespace.
		 * @param ctx - the client plugin context.
		 */
		async function mountRemote(ctx) {
			const generation = ++remoteGeneration;
			const remote = ctx.get("remote");
			if (remote === void 0 || typeof remote.$mount !== "function") return;
			try {
				await remote.$mount(REMOTE_CONTRIBUTION);
			} catch (error) {
				ctx.logger?.warn?.(`${PKG}: remote mount failed: ${String(error)}`);
			}
			/* $mount is asynchronous and the plugin may already be unmounted meanwhile — then the handle must not be written back. */
			if (generation !== remoteGeneration) return;
			sessionMenuRemote = ctx.get(`remote.${REMOTE_NS}`);
			sessionRemote = ctx.get("remote.session");
			directoryPickerRemote = ctx.get("remote.directoryPicker");
		}
		// #endregion

		// #region Plugin body
		/** The client services this plugin needs. */
		const inject = ["slots", "locale", "sessions", "workspaces", "remote"];

		/**
		 * Register the plugin: styles, strings, menu items, the leading status dot, the in-row delete button, the delete
		 * dialog, and "opening marks as read".
		 * @param ctx - the client plugin context.
		 */
		function apply(ctx) {
			pluginCtx = ctx;

			ctx.effect(() => {
				const style = document.createElement("style");
				style.textContent = STYLE;
				document.head.appendChild(style);
				return () => {
					style.remove();
				};
			}, `${PKG}: style`);

			ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${PKG}: dictionaries`);

			/* Only remembered, never released: a service reference owns nothing, and clearing it on teardown would make
			   a still-rendering component read the menu as "no native row" and fall back to our duplicate entry. */
			ctx.effect(() => {
				slotsService = ctx.slots;
			}, `${PKG}: slots`);

			ctx.effect(() => {
				sessionsList = ctx.get("sessions")?.list;
				workspacesList = ctx.get("workspaces")?.list;
				workspacesService = ctx.get("workspaces");
				if (typeof sessionsList?.subscribe !== "function" || typeof sessionsList?.getSnapshot !== "function") sessionsList = void 0;
				if (typeof workspacesList?.subscribe !== "function" || typeof workspacesList?.getSnapshot !== "function") workspacesList = void 0;
				if (sessionsList === void 0) return () => {};
				const reconcile = () => {
					const mainId = mainSessionId(sessionsList.getSnapshot());
					if (openGuard !== void 0 && mainId !== openGuard.sessionId) openGuard.leftMain = true;
					if (mainId === void 0) return;
					if (openGuard !== void 0 && openGuard.sessionId === mainId && !openGuard.leftMain) return;
					if (unreadIds.has(mainId)) setMarked(mainId, false);
				};
				reconcile();
				return sessionsList.subscribe(reconcile);
			}, `${PKG}: mark opened session as read`);

			ctx.effect(() => {
				void mountRemote(ctx).then(() => loadHostPlatform());
				return () => {
					remoteGeneration += 1;
					sessionMenuRemote = void 0;
					sessionRemote = void 0;
					directoryPickerRemote = void 0;
					hostPlatform = "";
					/* The lists name host applications; a remount may face another host, so nothing is worth keeping. */
					applicationCache.clear();
				};
			}, `${PKG}: remote`);

			ctx.slots.inject("shell.overlay", function* () {
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-delete-dialog",
					order: 60,
					locale: NS
				}, SessionDeleteDialog);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-open-toast",
					order: 61,
					locale: NS
				}, OpenFailureToast);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-export-dialog",
					order: 62,
					locale: NS
				}, SessionExportPickerDialog);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-export-result",
					order: 63,
					locale: NS
				}, ExportResultDialog);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-selection-bar",
					order: 64,
					locale: NS
				}, SessionSelectionBar);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-project-menu",
					order: 65,
					locale: NS
				}, ProjectMenuHost);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-project-edit",
					order: 66,
					locale: NS
				}, ProjectEditDialog);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-project-confirm",
					order: 67,
					locale: NS
				}, ProjectConfirmDialog);
				yield ctx.slots.register({
					name: "shell.overlay",
					id: "session-menu-relink",
					order: 68,
					locale: NS
				}, RelinkDialog);
			});

			ctx.slots.inject("sidebar.workspaces.session.menu.item", function* () {
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-mark-unread",
					order: 150,
					locale: NS
				}, MarkUnreadMenuItem);
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-copy",
					order: 500,
					locale: NS
				}, CopySubmenuMenuItem);
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-export",
					order: 510,
					locale: NS
				}, ExportSubmenuMenuItem);
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-reveal",
					order: 520,
					locale: NS
				}, RevealMenuItem);
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-open-with",
					order: 530,
					locale: NS
				}, OpenWithSubmenuMenuItem);
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-delete",
					order: 600,
					locale: NS
				}, DeleteMenuItem);
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-delete-archived",
					order: 610,
					locale: NS
				}, DeleteArchivedMenuItem);
			});

			ctx.effect(() => installHeaderButton(ctx), `${PKG}: header button`);

			/* Selection mode is off in normal use: the effect is always mounted, but the observer, the checkboxes and
			   the bar itself only exist while the mode is armed (see the "Message selection mode" region). */
			ctx.effect(() => installSelectionControls(ctx), `${PKG}: message selection`);

			ctx.effect(() => installProjectMenu(ctx), `${PKG}: project menu`);

			ctx.effect(() => installRelinkButton(ctx), `${PKG}: relink button`);
			ctx.effect(() => installPinnedShelf(ctx), `${PKG}: pinned shelf`);

			ctx.slots.inject("sidebar.workspaces.session.row.action", function* () {
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.row.action",
					id: "session-menu-row-delete",
					order: 300,
					locale: NS
				}, SessionRowDeleteButton);
			});

			ctx.slots.inject("sidebar.session.row.hover", function* () {
				yield ctx.slots.register({
					name: "sidebar.session.row.hover",
					id: "session-menu-hover-info",
					order: 20,
					locale: NS
				}, SessionHoverInfo);
			});

			ctx.slots.inject("sidebar.session.row.leading", function* () {
				yield ctx.slots.register({
					name: "sidebar.session.row.leading",
					id: "session-menu-unread-mark",
					order: 20,
					locale: NS
				}, SessionRowLeadingMark);
			});

			ctx.slots.inject("settings.section", function* () {
				return ctx.slots.register({
					name: "settings.section",
					id: "session-menu",
					order: 30,
					label: () => ctx.locale.bind(NS)("settings.title"),
					locale: NS
				}, SettingsSection);
			});

			/* Registered after the section so `settings.section` stays the first entry carrying this id. */
			ctx.slots.inject("settings.section.icon", function* () {
				return ctx.slots.register({
					name: "settings.section.icon",
					id: "session-menu",
					order: 30,
					locale: NS
				}, SettingsNavIcon);
			});
		}
		// #endregion

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
