/**
 * Client half: the session context menu (copy path, reveal, permanent delete), the in-row delete button, the
 * delete confirmation dialog, the hover card extras, the project menu and the relink dialog.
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
		/** Match the host cap, including when a refreshed client reaches an older host. */
		const DELETE_BATCH_LIMIT = 500;

		/** Chinese strings. */
		const zh = {
			"menu.copyPath": "复制工作目录",
			"menu.reveal": "在文件管理器中显示",
			"menu.revealFinder": "在访达中显示",
			"menu.revealExplorer": "在文件资源管理器中显示",
			"menu.openWithTitle": "其他应用打开",
			"menu.openWith": "用 {name} 打开",
			"menu.delete": "永久删除会话",
			"menu.deleteArchived": "删除所有已归档会话",
			"menu.deleteArchivedCount": "删除所有已归档会话（{n} 个）",
			"menu.moveToProject": "移至项目",
			"project.edit": "编辑项目…",
			"project.archiveAll": "全部归档…",
			"project.remove": "移除项目…",
			"project.removeTitle": "移除 {name}？",
			"project.removeDesc": "只从 DSH 中移除项目，不会删除电脑上的文件或会话记录。项目中的会话将移至「未分组」。",
			"project.removeConfirm": "移除项目",
			"project.archiveTitle": "要归档全部会话？",
			"project.archiveDesc": "将归档“{name}”下的 {n} 个会话，正在运行的会话会先停止。归档的会话不再显示在项目下，之后可以取消归档。",
			"project.archiveConfirm": "全部归档",
			"project.archiveFailed": "有 {failed} / {total} 个会话没能归档",
			"project.editTitle": "编辑项目",
			"project.create": "创建项目",
			"project.createTitle": "创建项目",
			"project.creating": "正在创建…",
			"project.createUnavailable": "当前宿主无法创建项目。",
			"project.namePlaceholder": "留空则使用主要文件夹名称",
			"project.adding": "正在选择文件夹…",
			"project.name": "项目名称",
			"project.nameOptional": "项目名称（选填）",
			"project.folders": "源文件夹",
			"project.primary": "主要",
			"project.setPrimary": "设为主要",
			"project.accessAdd": "添加文件夹",
			"project.accessAddTitle": "选择文件夹并授予项目写入权限",
			"project.accessUnavailable": "当前宿主无法管理项目文件夹。",
			"project.removeLocal": "移除本地项目",
			"project.removing": "正在移除…",
			"project.accessFailed": "目录授权操作失败：{message}",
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
			"settings.projectMenu.hint": "把项目行右侧的 ⋯ 换成编辑项目、归档与移除，并管理额外的源文件夹。",
			"relink.button": "批量移至项目",
			"relink.title": "批量移至项目",
			"relink.desc": "按原工作目录选择会话，再选择一个已有项目。",
			"relink.moved": "已移至「{name}」",
			"relink.noProjects": "暂无可选项目",
			"relink.noOtherProjects": "没有其他项目",
			"relink.recoveryFailed": "移动未完成，未能恢复原项目归属。会话记录仍在，请刷新后确认会话所在位置。",
			"relink.transferBusy": "这个会话正在移动，请稍后再试。",
			"relink.transferDenied": "只有宿主所有者可以跨项目移动会话。",
			"relink.transferFailed": "未能移至目标项目，请刷新后重试。",
			"relink.transferUnsupported": "当前宿主不支持跨项目移动，请重启 DSH 后再试。",
			"relink.running": "会话正在运行，结束后再移至项目",
			"relink.skipped": "跳过 {n} 个会话",
			"relink.changed": "会话或项目已变更，请重新选择。",
			"relink.listTitle": "待移动的会话",
			"relink.source": "会话来源",
			"relink.allSources": "全部未分组会话（{n}）",
			"relink.target": "目标项目",
			"relink.choose": "选择一个项目…",
			"relink.noFolder": "无工作目录",
			"relink.untitled": "未命名会话",
			"relink.empty": "现在没有落在「未分组」里的会话。",
			"relink.confirmCount": "移动 {n} 个会话",
			"relink.busy": "正在移动…",
			"relink.done": "已移动 {linked} 个会话",
			"relink.failed": "{failed} 个会话移动失败",
			"relink.failedShort": "未能移至项目",
			"relink.noTarget": "请先选择项目",
			"relink.unavailable": "宿主接口还没准备好，请重启 DSH 后再试。",
			"new.chooseProject": "选择项目",
			"new.searchProjects": "搜索项目",
			"new.noMatches": "没有匹配的项目",
			"new.withoutProject": "不在项目中工作",
			"new.addProject": "新建项目…",
			"new.switching": "正在切换到未分组会话…",
			"new.prompt": "随心输入",
			"new.createFailed": "无法开始未分组会话：{message}",
			"new.unavailable": "当前宿主不支持未分组新建，请重启 DSH 后再试。",
			"host.workspaceUnavailable": "当前宿主无法移动会话，请升级 DSH 后再试。",
			"host.workspaceCreateFailed": "宿主拒绝在这个文件夹上建项目。",
			"host.relinkFailed": "有会话没能重新链接。",
			"hover.copyError": "复制报错",
			"hover.copied": "已复制",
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
			"host.sessionIdRequired": "没有拿到会话 ID",
			"host.sessionIdsRequired": "没有拿到要删除的会话列表",
			"host.pathUnverified": "这个目录在宿主文件系统里对不上（路径没过校验）",
			"host.batchFailed": "一个会话都没删掉",
			"host.removeFailed": "删不掉：日志目录还在磁盘上",
			"host.deleteBusy": "会话记录仍被占用，未确认删除。请等当前操作结束后重试。",
			"host.deleteStopTimeout": "等待会话停止超时，未确认删除。请稍后重试。",
			"host.deleteUnsupported": "当前会话的存储方式不支持永久删除。",
			"host.deleteNativeFailed": "删除未能完整完成，部分记录可能已删除。请刷新后核对会话状态。",
			"host.deleteBatchLimit": "一次最多批量删除 500 条会话。本次未删除任何会话。请先单独删除部分会话，再重试。",
			"host.revealFailed": "没能在文件管理器里选中它",
			"host.applicationRequired": "没有指定要用哪个应用打开",
			"app.terminal": "终端",
			"app.finder": "访达",
			"app.explorer": "文件资源管理器",
			"app.windowsTerminal": "Windows 终端",
			"app.commandPrompt": "命令提示符",
			"app.powershell": "Windows PowerShell",
			"settings.title": "会话菜单",
			"settings.copy.label": "复制",
			"settings.copy.hint": "把会话的工作目录复制到剪贴板",
			"settings.reveal.label": "在文件管理器中显示",
			"settings.reveal.hint": "在文件管理器里打开会话目录并选中它",
			"settings.openWith.label": "其他应用打开",
			"settings.openWith.hint": "用本机装了的 IDE、编辑器或终端打开工作目录，补上系统列表里没有的那些",
			"settings.delete.label": "永久删除会话",
			"settings.delete.hint": "从磁盘上删掉日志文件，子会话一起删",
			"settings.deleteArchived.label": "删除所有已归档会话",
			"settings.deleteArchived.hint": "一次清空所有已归档会话的日志文件",
			"settings.hoverInfo.label": "悬浮卡",
			"settings.hoverInfo.hint": "鼠标停在会话行上，显示工作目录和上次报错",
			"close": "关闭"
		};

		/** English strings. */
		const en = {
			"menu.copyPath": "Copy working directory",
			"menu.reveal": "Show in File Manager",
			"menu.revealFinder": "Reveal in Finder",
			"menu.revealExplorer": "Show in File Explorer",
			"menu.openWithTitle": "Open with another app",
			"menu.openWith": "Open with {name}",
			"menu.delete": "Delete session",
			"menu.deleteArchived": "Delete all archived sessions",
			"menu.deleteArchivedCount": "Delete all archived sessions ({n})",
			"menu.moveToProject": "Move to project",
			"project.edit": "Edit project…",
			"project.archiveAll": "Archive all…",
			"project.remove": "Remove project…",
			"project.removeTitle": "Remove {name}?",
			"project.removeDesc": "This only removes the project from DSH. Your files and session history stay on disk. Sessions move to Ungrouped.",
			"project.removeConfirm": "Remove project",
			"project.archiveTitle": "Archive every session?",
			"project.archiveDesc": "This archives {n} sessions under “{name}” and stops the ones still running. Archived sessions leave the project and can be unarchived later.",
			"project.archiveConfirm": "Archive all",
			"project.archiveFailed": "{failed} of {total} sessions could not be archived",
			"project.editTitle": "Edit project",
			"project.create": "Create project",
			"project.createTitle": "Create project",
			"project.creating": "Creating…",
			"project.createUnavailable": "Creating projects is unavailable on this host.",
			"project.namePlaceholder": "Defaults to the primary folder name",
			"project.adding": "Choosing a folder…",
			"project.name": "Project name",
			"project.nameOptional": "Project name (optional)",
			"project.folders": "Source folders",
			"project.primary": "Primary",
			"project.setPrimary": "Set as primary",
			"project.accessAdd": "Add folder",
			"project.accessAddTitle": "Choose a folder and grant the project write access",
			"project.accessUnavailable": "Project folders are unavailable on this host.",
			"project.removeLocal": "Remove local project",
			"project.removing": "Removing…",
			"project.accessFailed": "Could not update directory access: {message}",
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
			"settings.projectMenu.hint": "Turns the ⋯ on a project row into edit project, archive and remove, and manages extra source folders.",
			"relink.button": "Move sessions in bulk",
			"relink.title": "Move sessions in bulk",
			"relink.desc": "Select sessions by their original working directory, then choose an existing project.",
			"relink.moved": "Moved to “{name}”",
			"relink.noProjects": "No projects available",
			"relink.noOtherProjects": "No other projects",
			"relink.recoveryFailed": "The move did not finish and the original project could not be restored. The session log is intact; refresh to check where the session appears.",
			"relink.transferBusy": "This session is already being moved. Try again shortly.",
			"relink.transferDenied": "Only the Host owner can move sessions between projects.",
			"relink.transferFailed": "Could not move to the destination project. Refresh and try again.",
			"relink.transferUnsupported": "This Host cannot move sessions between projects. Restart DSH and try again.",
			"relink.running": "Wait for the session to finish before moving it",
			"relink.skipped": "Skipped {n} session(s)",
			"relink.changed": "The session or project changed. Please select again.",
			"relink.listTitle": "Sessions to move",
			"relink.source": "Sessions from",
			"relink.allSources": "All ungrouped sessions ({n})",
			"relink.target": "Target project",
			"relink.choose": "Choose a project…",
			"relink.noFolder": "No working directory",
			"relink.untitled": "Untitled session",
			"relink.empty": "Nothing is stranded in “Ungrouped” right now.",
			"relink.confirmCount": "Move {n} session(s)",
			"relink.busy": "Moving…",
			"relink.done": "Moved {linked} session(s)",
			"relink.failed": "Could not move {failed} session(s)",
			"relink.failedShort": "Could not move to project",
			"relink.noTarget": "Choose a project first",
			"relink.unavailable": "The host endpoint is not ready; restart DSH and try again.",
			"new.chooseProject": "Choose project",
			"new.searchProjects": "Search projects",
			"new.noMatches": "No matching projects",
			"new.withoutProject": "Work without a project",
			"new.addProject": "Create project…",
			"new.switching": "Switching to an ungrouped session…",
			"new.prompt": "Ask anything",
			"new.createFailed": "Could not start an ungrouped session: {message}",
			"new.unavailable": "The host is not ready to create ungrouped sessions. Restart DSH and try again.",
			"host.workspaceUnavailable": "This host cannot move sessions; update DSH and try again.",
			"host.workspaceCreateFailed": "The host refused to create a project on that folder.",
			"host.relinkFailed": "Some sessions could not be relinked.",
			"hover.copyError": "Copy error",
			"hover.copied": "Copied",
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
			"host.sessionIdRequired": "No session id was given.",
			"host.sessionIdsRequired": "No session list was given.",
			"host.pathUnverified": "The host could not resolve that directory.",
			"host.batchFailed": "No sessions could be deleted.",
			"host.removeFailed": "Could not delete: the log directory is still on disk.",
			"host.deleteBusy": "The session records are still in use. Deletion was not confirmed. Wait for the current operation to finish, then try again.",
			"host.deleteStopTimeout": "Timed out waiting for the session to stop. Deletion was not confirmed. Try again shortly.",
			"host.deleteUnsupported": "The current session's storage does not support permanent deletion.",
			"host.deleteNativeFailed": "Deletion did not fully complete; some records may already be deleted. Refresh to check the session status.",
			"host.deleteBatchLimit": "You can delete at most 500 sessions at once. No sessions were deleted. Delete some individually, then try again.",
			"host.revealFailed": "Could not select it in the file manager.",
			"host.applicationRequired": "No application was specified",
			"app.terminal": "Terminal",
			"app.finder": "Finder",
			"app.explorer": "File Explorer",
			"app.windowsTerminal": "Windows Terminal",
			"app.commandPrompt": "Command Prompt",
			"app.powershell": "Windows PowerShell",
			"settings.title": "Session menu",
			"settings.copy.label": "Copy",
			"settings.copy.hint": "Copies the session's working directory to the clipboard",
			"settings.reveal.label": "Show in file manager",
			"settings.reveal.hint": "Reveals the session folder in your file manager",
			"settings.openWith.label": "Open with another app",
			"settings.openWith.hint": "Opens the working directory with an installed IDE, editor or terminal the system does not list",
			"settings.delete.label": "Delete session",
			"settings.delete.hint": "Removes the log from disk, child sessions too",
			"settings.deleteArchived.label": "Delete all archived sessions",
			"settings.deleteArchived.hint": "Clears the logs of every archived session at once",
			"settings.hoverInfo.label": "Hover card",
			"settings.hoverInfo.hint": "Shows the working directory and last error on hover",
			"close": "Close"
		};

		/** Class of this plugin's own settings-nav glyph; the section contributes it through `settings.section.icon`. */
		const SETTINGS_NAV_GLYPH_CLASS = "dsm-settings-nav-glyph";
		const RELINK_ICON_ID = "dsw-icon-link-outline-regular";
		const RELINK_FALLBACK_ICON = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="black"><path d="M6.5 9.5a2.5 2.5 0 0 0 3.5 0L13 6.5a2.5 2.5 0 0 0-3.5-3.5L8 4.5M9.5 6.5a2.5 2.5 0 0 0-3.5 0L3 9.5a2.5 2.5 0 0 0 3.5 3.5L8 11.5"/></svg>')}")`;

		/** The plugin icon (icon.svg: three session rows plus the trailing dots) as a single-colour CSS mask — only the alpha channel is used, the colour comes from currentColor. */
		const SETTINGS_NAV_ICON = "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20x='3.5'%20y='6.8'%20width='17'%20height='2.8'%20rx='1.4'%20fill='%23000'/%3E%3Crect%20x='3.5'%20y='14.6'%20width='17'%20height='2.8'%20rx='1.4'%20fill='%23000'/%3E%3Crect%20x='3.5'%20y='22.4'%20width='10.5'%20height='2.8'%20rx='1.4'%20fill='%23000'/%3E%3Ccircle%20cx='26'%20cy='8.2'%20r='1.9'%20fill='%23000'/%3E%3Ccircle%20cx='26'%20cy='16'%20r='1.9'%20fill='%23000'/%3E%3Ccircle%20cx='26'%20cy='23.8'%20r='1.9'%20fill='%23000'/%3E%3C/svg%3E\")";

		/** Plugin styles injected once; class names all use the dsm- prefix to avoid clashing with other plugins. */
		const STYLE = [
			'.dsm-icon-button{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:0;border-radius:4px;background:none;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
			'.dsm-icon-button:hover{color:var(--dsw-alias-label-primary)}',
			'.dsm-icon-button[data-tone="danger"]:hover{color:var(--dsw-alias-state-error-primary)}',
			'.dsm-header-button{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer}',
			'.dsm-header-button:hover{background:var(--dsw-alias-interactive-bg-hover)}',
			'.dsm-header-button[data-tone="danger"]:hover{color:var(--dsw-alias-state-error-primary)}',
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
			'[data-session-menu-project-menu="true"]{background:var(--dsw-alias-interactive-bg-hover);border-radius:var(--dsw-radius-md)}',
			'[data-session-menu-project-menu="true"] [class*="rowActions"]{opacity:1}',
			'.dsm-project-modal.dsm-project-modal{width:min(560px,100%)}',
			'.dsm-project-confirm-modal.dsm-project-confirm-modal{width:min(440px,100%)}',
			'.dsm-project-field{display:flex;flex-direction:column;gap:6px;margin:0 0 16px}',
			'.dsm-project-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
			'.dsm-project-input{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}',
			'.dsm-project-input:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}',
			'.dsm-project-name-field{display:flex;align-items:center;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);margin-bottom:16px}',
			'.dsm-project-name-label{display:block;margin-bottom:6px}',
			'.dsm-project-name-field .dsm-project-input{min-width:0;min-height:40px;font-size:14px}',
			'.dsm-project-name-field:focus-within{border-color:var(--dsw-alias-state-business-primary)}',
			'.dsm-project-name-field .dsm-project-input{border:0;border-radius:0}',
			'.dsm-project-name-icon{display:inline-flex;flex:none;padding:0 10px;color:var(--dsw-alias-menu-icon)}',
			'.dsm-project-folder-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);overflow:auto;max-height:clamp(100px,35vh,280px);overscroll-behavior:contain}',
			'.dsm-project-folder-list>*{flex-shrink:0}',
			'.dsm-project-folder-list .dsm-project-add:first-child{justify-content:center;min-height:88px;border-top:0;font-size:14px}',
			'.dsm-project-folder-list .dsm-project-add:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}',
			'.dsm-project-folder-list .dsm-project-add:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-3px}',
			'.dsm-project-folder .dsm-icon-button{width:24px;height:24px}',
			'.dsm-project-folder .dsm-icon-button:hover{background:var(--dsw-alias-interactive-bg-hover)}',
			'.dsm-project-confirm-modal button.dsm-project-remove-confirm{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,currentColor 12%,transparent);border-color:transparent}',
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
			'.dsm-project-promote{padding:3px 8px;border:0;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}',
			'@media(hover:hover){.dsm-project-promote{opacity:0}.dsm-project-folder:hover .dsm-project-promote,.dsm-project-folder:focus-within .dsm-project-promote{opacity:1}}',
			'.dsm-project-remove-local.dsm-project-remove-local{margin-right:auto;color:var(--dsw-alias-state-text-error,#ef6666);background:color-mix(in srgb,currentColor 14%,transparent)}',
			'.dsm-project-add{display:flex;align-items:center;gap:8px;width:100%;min-height:40px;padding:8px 10px;border:0;border-top:.5px solid var(--dsw-alias-border-l2);background:none;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:18px;text-align:left;cursor:pointer}',
			'.dsm-project-add:hover:not(:disabled){color:var(--dsw-alias-label-primary)}',
			'.dsm-project-hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
			'.dsm-relink-button{display:inline-flex;flex:none;align-items:center;justify-content:center;width:24px;height:24px;margin:-4px;padding:0;border:0;border-radius:var(--dsw-radius-xs);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
			`:root:not(:has(#${RELINK_ICON_ID})) .dsm-relink-button>svg{display:none}`,
			`:root:not(:has(#${RELINK_ICON_ID})) .dsm-relink-button::before{content:"";width:14px;height:14px;background:currentColor;mask:${RELINK_FALLBACK_ICON} center/contain no-repeat}`,
			'.dsm-relink-button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}',
			// Keep the action in the Tab order, but out of the layout and hit testing until row hover or keyboard focus.
			// Non-hover devices use the native action strip's existing expanded/collapsed rules.
			'@media(hover:hover){[data-row-key="workspace:"]>[class*="rowActions"]:has(>.dsm-relink-button){display:inline-flex}[data-row-key="workspace:"]:not(:hover)>[class*="rowActions"]:has(>.dsm-relink-button:not(:focus-visible)){position:absolute;opacity:0;pointer-events:none}.dsm-relink-button:hover{color:var(--dsw-alias-label-primary)}}',
			'.dsm-relink-modal.dsm-relink-modal{width:min(560px,100%)}',
			'.dsm-relink-list{display:flex;flex-direction:column;max-height:220px;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md)}',
			'.dsm-relink-row{display:flex;flex-direction:column;flex:none;gap:1px;padding:6px 10px;border-top:.5px solid var(--dsw-alias-border-l2)}',
			'.dsm-relink-row:first-child{border-top:0}',
			'.dsm-relink-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary)}',
			'.dsm-relink-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
			'.dsm-relink-empty{padding:10px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
			'button[data-dsm-project-placeholder],button[data-dsm-project-placeholder]>svg{color:var(--dsw-alias-label-tertiary)}',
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
			// The official separatorBefore is only a 0.5px translucent hairline, nearly invisible on frosted glass, so a 1px line of the same color is drawn here.
			'.dsm-sep{height:1px;margin:3px 2px;background:var(--dsw-alias-border-l2)}',
			'.dsm-app-icon{width:14px;height:14px;object-fit:contain;flex:none}',
			// The settings nav renders this plugin's own glyph through the `settings.section.icon` slot (see SettingsNavIcon); the mask keeps it a currentColor shape so hover and selection tint it like the shipped icons.
			`.${SETTINGS_NAV_GLYPH_CLASS}{display:block;flex:none;background:currentColor;-webkit-mask:${SETTINGS_NAV_ICON} center/contain no-repeat;mask:${SETTINGS_NAV_ICON} center/contain no-repeat}`
		].join("\n");

		// #region Item switches
		/**
		 * Which menu entries and row decorations this plugin renders at all. These live only in the browser; one
		 * switch per feature, and a feature that is off renders nothing — no disabled placeholder and no orphan
		 * separator left behind.
		 */
		const ITEMS_KEY = "dsh.session-menu.items.v1";

		/** Every switch key, in the order the settings page lists them. */
		const ITEM_KEYS = ["copy", "reveal", "openWith", "delete", "deleteArchived", "hoverInfo", "projectMenu"];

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
				for (const key of ITEM_KEYS) if (typeof parsed[key] === "boolean") items[key] = parsed[key];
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
			return React.useSyncExternalStore(subscribeItems, readItems, readItems);
		}
		// #endregion

		// #region Client service access
		/** Session list snapshot source (bound in apply): the copy item, the hover card and the delete flow all read it. */
		let sessionsList;
		/** Workspace list snapshot source (bound in apply): used to tell whether a row is archived. */
		let workspacesList;
		/** Workspace service (bound in apply): renaming, reordering, archiving and removing a project all go through it. */
		let workspacesService;
		/** Host Remote: deleting a session, revealing a path and opening a workspace all go through `remote.sessionMenu`. */
		let sessionMenuRemote;
		/** Whether this host exposes the create-project endpoints; older hosts keep the kernel's folder-picker flow. */
		let createProjectSupported = false;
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
		 * Main view session id, using the live reference when available: the removal event can drop its list row before the Remote resolves.
		 * @returns the session id or undefined.
		 */
		function currentMainSessionId() {
			try {
				const facade = pluginCtx?.get?.("uiWorkspace");
				const navigation = facade?.[Symbol.for("cordis.original")] ?? facade;
				if (navigation && "mainReference" in navigation) return navigation.mainReference?.sessionId;
				return mainSessionId(sessionsList?.getSnapshot());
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

		// #region Host platform
		/** Host platform (`darwin` / `win32` / …); asked once after the plugin mounts the Remote service, then kept. */
		let hostPlatform = "";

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

		// #region Settings section
		/**
		 * The switch rows: `[switch key, string key prefix]`.
		 *
		 * The label is always `<prefix>.label` and the second line is always `<prefix>.hint`.
		 */
		const SETTINGS_ROWS = [
			["copy", "settings.copy"],
			["reveal", "settings.reveal"],
			["openWith", "settings.openWith"],
			["delete", "settings.delete"],
			["deleteArchived", "settings.deleteArchived"],
			["hoverInfo", "settings.hoverInfo"],
			["projectMenu", "settings.projectMenu"]
		];

		/**
		 * This plugin's page in Settings: one switch per menu entry / row decoration, in a single flat list.
		 *
		 * The switches write straight to the browser store instead of staging a form — they are a view preference,
		 * not deployment configuration, and every seat subscribes to the same store, so a flip takes effect while the
		 * settings panel is still open (no save button, no restart).
		 *
		 * @param props - the framework's standard slot props; only `t` (bound to this namespace) is used.
		 */
		function SettingsSection({ t }) {
			const items = useItems();
			const rows = SETTINGS_ROWS.map(([key, prefix]) => {
				const label = t(`${prefix}.label`);
				return h("div", {
					key,
					className: "dsm-settings-row",
					"data-session-menu-setting": key
				}, h("div", { className: "dsm-settings-copy" },
					h("div", { className: "dsm-settings-label" }, label),
					h("div", { className: "dsm-settings-hint" }, t(`${prefix}.hint`))),
				h(primitives.Switch, {
					checked: items[key] !== false,
					label,
					onChange: (next) => setItem(key, next)
				}));
			});
			return h("section", { className: "dsm-settings" },
				h("h2", { className: "dsm-settings-title" }, t("settings.title")),
				h("div", { className: "dsm-settings-list" }, rows));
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

		/** Menu item: copy the session's working directory to the clipboard. */
		function CopyMenuItem({ sessionId, useMenuOpenState, t }) {
			const row = useSessionRow(sessionId);
			const closeMenu = menuCloser(useMenuOpenState);
			const cwd = typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : void 0;
			if (useItems().copy === false) return null;
			if (cwd === void 0) return null;
			return h(Fragment, null,
				h(MenuSeparator),
				h(primitives.MenuItemButton, {
					icon: h(primitives.IconFolderOpenRegular),
					onSelect: () => {
						closeMenu?.(false);
						void primitives.writeClipboard(cwd);
					}
				}, t("menu.copyPath")));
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
			"delete-busy": "host.deleteBusy",
			"delete-stop-timeout": "host.deleteStopTimeout",
			"delete-unsupported": "host.deleteUnsupported",
			"delete-native-failed": "host.deleteNativeFailed",
			"delete-batch-limit": "host.deleteBatchLimit",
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
		 * Ask the host to reveal a path in the file manager.
		 *
		 * DSH 0.3 removed the official `session.openWorkspacePath` Remote (native opening moved to the
		 * `desktopFiles` service), and that method was the only kernel API behind this action. Going through this
		 * plugin's own `revealPath` keeps one code path on 0.2 and 0.3 alike — and its wording already follows the
		 * host platform.
		 *
		 * Every failure shows an overlay notice — a path the host refuses to verify is otherwise invisible, and the
		 * user just thinks the click did nothing.
		 *
		 * @param path - target path.
		 * @param options - `{ t }`.
		 */
		async function openPath(path, options) {
			const say = (key, params) => text(key, params, options?.t);
			const failed = (message) => {
				showOpenFailure(message === "" ? say("open.failed") : say("open.failedWith", { message }));
			};
			if (sessionMenuRemote === void 0) {
				showOpenFailure(say("open.unavailable"));
				return;
			}
			const call = await callHost(() => sessionMenuRemote.revealPath(path));
			if (!call.ok) {
				failed(call.message);
				return;
			}
			const value = call.value;
			if (value === null || typeof value !== "object" || value.ok !== true) failed(businessFailure(value, options?.t));
		}

		/**
		 * The applications this plugin's host half probed: IDEs, editors, AI apps and terminals installed on the
		 * machine. They complement the kernel's own "Open in" submenu, which only lists applications the system
		 * registered as able to open a folder — VS Code, Cursor and most terminals do not register, so they never
		 * show up there.
		 *
		 * @returns `[{ id, name, kind, icon }]`; empty until the host answers or when it is not mounted.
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
						kind: typeof entry?.kind === "string" ? entry.kind : "editor",
						icon: typeof entry?.icon === "string" ? entry.icon : ""
					}));
			} catch (_error) {
				/* Host half not restarted yet: the menu stays empty instead of breaking the whole row. */
				return [];
			}
		}

		/**
		 * Subscribe to the probed application list; late is fine, the component re-renders when it arrives.
		 * @returns the application array.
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

		/**
		 * Names that must follow the interface language. Everything else keeps the system's own display name,
		 * with the `.app` / `.exe` suffix stripped.
		 */
		const APP_NAME_KEYS = {
			terminal: "app.terminal",
			finder: "app.finder",
			wt: "app.windowsTerminal",
			cmd: "app.commandPrompt",
			powershell: "app.powershell"
		};

		/**
		 * The name an application shows in the menu.
		 * @param application - `{ id, name }`; `id` is the absolute application path.
		 * @param platform - the host OS, not the browser OS.
		 * @param t - the string function injected by the component.
		 * @returns the display name.
		 */
		function appName(application, platform, t) {
			const id = typeof application?.id === "string" ? application.id : "";
			const file = id.split(/[\\/]/).pop() ?? "";
			if (platform === "win32" && file.toLowerCase() === "explorer.exe") return t("app.explorer");
			const base = file.replace(/\.(app|exe)$/i, "");
			if (base !== "") {
				const key = APP_NAME_KEYS[base.toLowerCase()];
				return key === void 0 ? base : t(key);
			}
			return typeof application?.name === "string" && application.name !== "" ? application.name : id;
		}

		/**
		 * Open the session's working directory with one probed application, through this plugin's host method:
		 * the official `openWorkspacePath` validates Launch Services registration first, which is exactly what
		 * terminals and IDEs lack.
		 *
		 * @param path - working directory.
		 * @param application - application id from the probed list.
		 * @param t - the string function injected by the component.
		 */
		async function openWithDeveloper(path, application, t) {
			if (sessionMenuRemote === void 0) {
				showOpenFailure(text("open.unavailable", void 0, t));
				return;
			}
			const call = await callHost(() => sessionMenuRemote.openWorkspaceWith(path, application));
			if (!call.ok) {
				showOpenFailure(text("open.failedWith", { message: call.message }, t));
				return;
			}
			const value = call.value;
			if (value === null || typeof value !== "object" || value.ok !== true) {
				const message = businessFailure(value, t);
				showOpenFailure(message === "" ? text("open.failed", void 0, t) : text("open.failedWith", { message }, t));
			}
		}

		/** Menu item: open the working directory with one of the probed developer tools (submenu). */
		function OpenWithMenuItem({ sessionId, useMenuOpenState, t }) {
			const row = useSessionRow(sessionId);
			const applications = useDeveloperApplications();
			const platform = useHostPlatform();
			const cwd = typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : void 0;
			if (useItems().openWith === false) return null;
			const items = applications.map((application) => ({
				key: application.id,
				label: t("menu.openWith", { name: appName(application, platform, t) }),
				icon: application.icon === ""
					? h(primitives.IconRightUpOutlineRegular)
					: h("img", { className: "dsm-app-icon", src: application.icon, alt: "" }),
				run: () => {
					if (cwd !== void 0) void openWithDeveloper(cwd, application.id, t);
				}
			}));
			return h(SubmenuMenuItem, {
				icon: h(primitives.IconRightUpOutlineRegular),
				label: t("menu.openWithTitle"),
				items,
				useMenuOpenState
			});
		}

		/** Menu group separator (a bit more visible than the official 0.5px hairline, see the STYLE comment). */
		function MenuSeparator() {
			return h("div", { className: "dsm-sep", role: "separator" });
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
		 * Extra information in the session row hover card: working directory and last error; inserted between the
		 * relative time and the status row of the official hover card, reusing its font size and palette, and only
		 * adding what the official card does not have.
		 */
		function SessionHoverInfo({ sessionId, t }) {
			const row = useSessionRow(sessionId);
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

		/** Labels used by the kernel's sidebar add-workspace button. */
		const ADD_WORKSPACE_LABELS = new Set(["添加工作区", "Add workspace", "新增工作區", "ワークスペースを追加"]);

		function isAddWorkspaceButton(button) {
			if (button === null || button === void 0 || typeof button.getAttribute !== "function") return false;
			if (typeof button.closest === "function" && button.closest("[data-row-key]") !== null) return false;
			const label = button.getAttribute("aria-label") ?? "";
			return ADD_WORKSPACE_LABELS.has(label);
		}

		function matchesAddWorkspaceShortcut(button, event) {
			return (button.getAttribute("aria-keyshortcuts") ?? "").toLowerCase().split(/\s+/).some(shortcut => {
				const parts = shortcut.split("+");
				if (!/^(?:key)?o$/.test(parts.pop() ?? "")) return false;
				return parts.includes("meta") === !!event.metaKey &&
					(parts.includes("control") || parts.includes("ctrl")) === !!event.ctrlKey &&
					parts.includes("alt") === !!event.altKey && parts.includes("shift") === !!event.shiftKey;
			});
		}

		/**
		 * Replace the kernel's add-workspace button and its advertised shortcut with the Codex-style
		 * create-project draft. The switch turned off returns the native behavior untouched.
		 *
		 * @param ctx - the client plugin context.
		 * @returns the cleanup function.
		 */
		function installCreateProject(ctx) {
			const body = typeof document === "undefined" ? null : document?.body ?? null;
			if (body === null || typeof body.addEventListener !== "function") return () => {};
			const windowRef = typeof window === "undefined" ? null : window;
			const t = typeof ctx?.locale?.bind === "function" ? ctx.locale.bind(NS) : (key) => zh[key] ?? key;
			const modalOpen = () => projectEditRequest !== null || projectMenuRequest !== null || projectConfirmRequest !== null;
			const onClick = (event) => {
				if (itemSettings.projectMenu === false) return;
				if (createProjectSupported !== true) return;
				const target = event?.target;
				if (target === null || target === void 0 || typeof target !== "object") return;
				const element = typeof target.closest === "function" ? target : target.parentElement;
				if (element === null || element === void 0 || typeof element.closest !== "function") return;
				const button = element.closest("button");
				if (!isAddWorkspaceButton(button)) return;
				if (typeof event.preventDefault === "function") event.preventDefault();
				if (typeof event.stopPropagation === "function") event.stopPropagation();
				if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
				if (projectEditRequest === null) openProjectCreate(t);
			};
			const onKeyDown = (event) => {
				if (itemSettings.projectMenu === false) return;
				if (createProjectSupported !== true) return;
				if (event === null || event === void 0 || typeof event !== "object") return;
				if (event.defaultPrevented === true || event.isComposing === true || event.repeat === true) return;
				const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
				const code = typeof event.code === "string" ? event.code : "";
				if (code !== "KeyO" && key !== "o") return;
				if (![...body.querySelectorAll("button")].some(button => isAddWorkspaceButton(button) && matchesAddWorkspaceShortcut(button, event))) return;
				if (modalOpen()) return;
				/* The kernel blocks shortcuts for unrelated modals; mirror that check so the draft never stacks on top. */
				if (typeof document.querySelector === "function" && document.querySelector('[role="dialog"][aria-modal="true"]') !== null) return;
				if (typeof event.preventDefault === "function") event.preventDefault();
				if (typeof event.stopPropagation === "function") event.stopPropagation();
				if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
				openProjectCreate(t);
			};
			body.addEventListener("click", onClick, true);
			if (windowRef !== null && typeof windowRef.addEventListener === "function") {
				windowRef.addEventListener("keydown", onKeyDown, true);
			}
			return () => {
				body.removeEventListener("click", onClick, true);
				if (windowRef !== null && typeof windowRef.removeEventListener === "function") {
					windowRef.removeEventListener("keydown", onKeyDown, true);
				}
				if (projectEditRequest?.mode === "create") closeProjectEdit();
			};
		}
		// #endregion

		// #region Delete confirmation dialog
		/** Confirmation before permanent deletion: the same skeleton as the official archive dialog, danger-colored confirm button, no checkbox. */
		function DeleteConfirmForm({ request, t }) {
			const bulk = request.mode === "all";
			const overLimit = bulk && request.sessionIds.length > DELETE_BATCH_LIMIT;
			const [busy, setBusy] = React.useState(false);
			const [error, setError] = React.useState(null);
			const [partial, setPartial] = React.useState(null);
			const close = () => {
				if (!busy) closeDeleteDialog();
			};
			/** Failure reason: reuse what the host reported, otherwise fall back to the "service is not ready" string. */
			const reasonOf = (message) => (message === "" ? t("delete.unavailable") : message);
			const confirm = () => {
				if (busy || overLimit) return;
				setBusy(true);
				setError(null);
				setPartial(null);
				void (async () => {
					try {
						if (sessionMenuRemote === void 0 && pluginCtx !== void 0) await mountRemote(pluginCtx);
						if (sessionMenuRemote === void 0) throw new Error(t("delete.unavailable"));
						if (bulk) {
							const call = await callHost(() => sessionMenuRemote.deleteSessions(request.sessionIds));
							const value = call.value;
							/* A protocol-layer failure (not connected / endpoint gone) yields no business result at all, so the whole batch counts as failed. */
							if (!call.ok) throw new Error(reasonOf(call.message));
							if (value === null || typeof value !== "object") throw new Error(t("delete.unavailable"));
							/* Only zero deletions count as a total failure (the host may have rejected the whole batch). */
							if (value.ok !== true && (value.deleted ?? 0) === 0) throw new Error(reasonOf(businessFailure(value, t)));
							/* Older hosts only send counts. Never infer which active Session they removed. */
							const current = currentMainSessionId();
							if (current !== void 0 && Array.isArray(value.removedIds) && value.removedIds.includes(current)) clearMainView();
							/* On partial failure stay in the dialog and report the counts, so the user knows which step did not work. */
							if ((value.failed ?? 0) > 0) {
								setPartial({ done: value.deleted ?? 0, failed: value.failed });
								return;
							}
							closeDeleteDialog();
							return;
						}
						const call = await callHost(() => sessionMenuRemote.deleteSession(request.sessionId));
						const value = call.value;
						if (!call.ok) throw new Error(reasonOf(call.message));
						if (value === null || typeof value !== "object" || value.ok !== true) throw new Error(reasonOf(businessFailure(value, t)));
						if (value.removed === true && currentMainSessionId() === request.sessionId) clearMainView();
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
					h(primitives.Button, { variant: "outline", disabled: busy || overLimit, onClick: confirm },
						h("span", { className: "dsm-danger-label" }, bulk ? t("delete.archivedConfirm") : t("delete.confirm")))),
				children: [
					busy && h("div", { className: "dsm-status-text", role: "status", key: "busy" }, bulk ? t("delete.archivedPending") : t("delete.pending")),
					partial !== null && h("div", { className: "dsm-status-text", role: "status", key: "partial" },
						t(bulk ? "delete.archivedPartial" : "delete.partial", { done: partial.done, failed: partial.failed })),
					(error !== null || overLimit) && h("div", { className: "dsm-error-text", role: "alert", key: "error" },
						t("delete.failedWith", { message: error ?? t("host.deleteBatchLimit") }))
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
			 * the move action can attach those sessions to another project.
		 *
		 * Folder selections stay in the dialog until the Host saves the workspace and its grants.
		 */

		/** Marker on the row whose menu is open, so it stays highlighted while the pointer is on the backdrop. */
		const PROJECT_OPEN_MARKER = "data-session-menu-project-menu";
		/** The kernel's project row / its action cluster / the span holding the title. */
		const WORKSPACE_ROW_SELECTOR = '[data-row-key^="workspace:"]';
		const WORKSPACE_ACTIONS_SELECTOR = '[class*="rowActions"]';

		/** The workspace rows the kernel is currently showing (empty until the list model pushes its first snapshot). */
		function workspaceViews() {
			const snapshot = workspacesList?.getSnapshot?.();
			const items = snapshot?.items;
			if (!Array.isArray(items)) return [];
			return items.filter((item) => item !== null && typeof item === "object" && typeof item.workspaceId === "string" && item.workspaceId !== "");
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
		 * The rows of one project menu. Session counts are read live, so the labels under the pointer follow the list.
		 *
		 * @param request - the open request.
		 * @param t - string function.
		 * @param platform - host platform (`darwin` / `win32`), for the reveal label.
		 * @returns the entry list `{ key, label, icon, run, danger?, disabled?, separatorBefore? }`.
		 */
		function projectMenuEntries(request, t, platform) {
			const workspace = findWorkspace(request.workspaceId);
			const path = typeof workspace?.path === "string" ? workspace.path : request.path;
			const title = typeof workspace?.title === "string" ? workspace.title : request.title;
			const sessions = projectSessions(workspace ?? { sessionIds: [] });
			return [{
				key: "edit",
				label: t("project.edit"),
				icon: h(primitives.IconEditOutlineRegular),
				run: () => openProjectEdit({
					workspaceId: request.workspaceId,
					path,
					title
				}, t)
			}, {
				key: "reveal",
				label: t(REVEAL_LABEL_KEYS[platform] ?? "menu.reveal"),
				icon: h(primitives.IconBrowseOutlineRegular),
				run: () => {
					if (path !== "") void openPath(path, { t });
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
			/* List pushes must redraw the labels while the menu is open. */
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

		/** Pending edit draft, or null when the editor is closed. */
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
		function openProjectEdit(seed, t) {
			const workspace = findWorkspace(seed.workspaceId);
			const path = workspace?.path ?? seed.path;
			const title = workspace?.title ?? seed.title;
			const request = {
				mode: "edit", workspaceId: seed.workspaceId, id: {}, name: title, title,
				paths: path ? [path] : [], primary: path, baselinePaths: [], tickets: [],
				access: "loading", canAdd: false, picking: false, busy: false, error: null,
				confirmRemove: false, removeError: null
			};
			projectEditRequest = request;
			publishProjectEdit();
			void loadProjectFolders(request, t);
		}

		/** Open a draft with an optional name and one or more source folders. */
		function openProjectCreate(t, onCreated) {
			const request = {
				mode: "create", workspaceId: null, id: {}, name: "", title: "",
				paths: [], primary: "", baselinePaths: [], tickets: [],
				access: "loading", canAdd: false, picking: false, busy: false, error: null,
				confirmRemove: false, removeError: null, onCreated
			};
			projectEditRequest = request;
			publishProjectEdit();
			void loadProjectCreateAccess(request, t);
		}

		async function loadProjectCreateAccess(request, t) {
			const host = sessionMenuRemote;
			if (typeof host?.projectCreateAccess !== "function") {
				updateProjectEdit({ access: "unsupported", error: t("project.createUnavailable") });
				return;
			}
			const { ok, value } = await callHost(() => host.projectCreateAccess());
			if (projectEditRequest?.id !== request.id) return;
			if (ok && value?.ok === true && typeof value.canAdd === "boolean") {
				updateProjectEdit({ access: "ready", canAdd: value.canAdd });
			} else if (ok && value?.code === "unsupported") {
				updateProjectEdit({ access: "unsupported", error: t("project.createUnavailable") });
			} else {
				updateProjectEdit({ access: "failed", error: t("project.createUnavailable") });
			}
		}

		async function loadProjectFolders(request, t) {
			const host = sessionMenuRemote;
			if (typeof host?.projectDirectoryAccess !== "function") {
				updateProjectEdit({ access: "unsupported" });
				return;
			}
			const { ok, value } = await callHost(() => host.projectDirectoryAccess(request.workspaceId));
			if (projectEditRequest?.id !== request.id) return;
			if (ok && value?.ok === true && Array.isArray(value.paths) && typeof value.canAdd === "boolean") {
				const paths = value.paths.filter((path) => typeof path === "string" && path !== "");
				updateProjectEdit({ access: "ready", canAdd: value.canAdd, baselinePaths: paths,
					paths: [...new Set([...request.paths, ...paths])] });
			} else if (ok && value?.code === "unsupported") {
				updateProjectEdit({ access: "unsupported" });
			} else {
				updateProjectEdit({ access: "failed", error: t("project.accessUnavailable") });
			}
		}

		function closeProjectEdit() {
			if (projectEditRequest === null) return;
			projectEditRequest = null;
			publishProjectEdit();
		}

		/** Format a service error without exposing any dialog internals. */
		function projectErrorText(reason) {
			return reason instanceof Error ? reason.message : String(reason);
		}

		function defaultProjectName(request) {
			if (request.mode !== "create" || !request.primary) return "";
			const path = request.primary;
			// The Host and client can run on different platforms. POSIX folder names can contain backslashes.
			const separator = /^[a-z]:[\\/]|^\\\\/i.test(path) ? /[\\/]/ : "/";
			return path.split(separator).filter(Boolean).at(-1)?.trim() || path;
		}

		async function saveProjectEdit(t) {
			const request = projectEditRequest;
			if (request === null || request.busy || request.picking) return;
			const creating = request.mode === "create";
			if (creating ? request.access !== "ready" : (request.access !== "ready" && request.access !== "unsupported")) return;
			const name = request.name.trim() || defaultProjectName(request);
			if (name === "") {
				updateProjectEdit({ error: t("project.nameRequired") });
				return;
			}
			if (!request.primary) return;
			updateProjectEdit({ busy: true, error: null });
			try {
				if (creating) {
					const host = sessionMenuRemote;
					if (typeof host?.createProject !== "function") throw new Error(t("project.unavailable"));
					const { ok, value, message } = await callHost(() => host.createProject(name, {
						primary: request.primary,
						paths: request.paths.filter((path) => path !== request.primary),
						tickets: request.tickets.filter((item) => request.paths.includes(item.path)).map((item) => item.ticket)
					}));
					if (!ok || value?.ok !== true) throw new Error(message || value?.error || t("project.unavailable"));
					if (projectEditRequest?.id === request.id) {
						closeProjectEdit();
						if (typeof value.workspaceId === "string") request.onCreated?.(value.workspaceId);
					}
					return;
				} else if (request.access === "unsupported") {
					if (workspacesService === void 0) throw new Error(t("project.unavailable"));
					if (name !== request.title) await workspacesService.rename(request.workspaceId, name);
				} else {
					const host = sessionMenuRemote;
					if (typeof host?.saveProjectEdit !== "function") throw new Error(t("project.unavailable"));
					const { ok, value, message } = await callHost(() => host.saveProjectEdit(request.workspaceId, {
						name,
						primary: request.primary,
						paths: request.paths.filter((path) => path !== request.primary),
						baselinePaths: request.baselinePaths,
						tickets: request.tickets.filter((item) => request.paths.includes(item.path)).map((item) => item.ticket),
						remove: false
					}));
					if (!ok || value?.ok !== true) throw new Error(message || value?.error || t("project.unavailable"));
				}
				if (projectEditRequest?.id === request.id) closeProjectEdit();
			} catch (reason) {
				if (projectEditRequest?.id === request.id) updateProjectEdit({ busy: false, error: projectErrorText(reason) });
			}
		}

		/**
		 * Remove the project after the edit dialog's confirmation modal. The edit dialog stays behind the modal;
		 * cancelling only closes the modal, confirming removes the registration and closes both.
		 */
		async function removeProjectFromEdit(t) {
			const request = projectEditRequest;
			if (request === null || request.mode === "create" || request.busy || request.picking) return;
			updateProjectEdit({ busy: true, removeError: null });
			try {
				if (request.access === "unsupported") {
					if (workspacesService === void 0) throw new Error(t("project.unavailable"));
					await workspacesService.delete(request.workspaceId);
				} else {
					const host = sessionMenuRemote;
					if (typeof host?.saveProjectEdit !== "function") throw new Error(t("project.unavailable"));
					const { ok, value, message } = await callHost(() => host.saveProjectEdit(request.workspaceId, {
						name: request.name.trim(),
						primary: request.primary,
						paths: request.paths.filter((path) => path !== request.primary),
						baselinePaths: request.baselinePaths,
						tickets: request.tickets.filter((item) => request.paths.includes(item.path)).map((item) => item.ticket),
						remove: true
					}));
					if (!ok || value?.ok !== true) throw new Error(message || value?.error || t("project.unavailable"));
				}
				if (projectEditRequest?.id === request.id) closeProjectEdit();
			} catch (reason) {
				if (projectEditRequest?.id === request.id) updateProjectEdit({ busy: false, removeError: projectErrorText(reason) });
			}
		}

		async function addProjectFolder(t) {
			const request = projectEditRequest;
			const host = sessionMenuRemote;
			const creating = request?.mode === "create";
			if (request === null || request.busy || request.picking || !request.canAdd) return;
			if (creating ? typeof host?.pickProjectCreateDirectory !== "function" : typeof host?.pickProjectDirectory !== "function") return;
			updateProjectEdit({ picking: true, error: null });
			const { ok, value, message } = creating
				? await callHost(() => host.pickProjectCreateDirectory())
				: await callHost(() => host.pickProjectDirectory(request.workspaceId));
			const current = projectEditRequest;
			if (current?.id !== request.id) return;
			if (!ok || value?.ok !== true || (value.path !== null && (typeof value.path !== "string" || typeof value.ticket !== "string"))) {
				updateProjectEdit({ picking: false, error: message || value?.error || t("project.accessUnavailable") });
				return;
			}
			if (value.path === null) {
				updateProjectEdit({ picking: false });
				return;
			}
			if (current.paths.includes(value.path)) {
				updateProjectEdit({ picking: false, error: t("project.folderDuplicate") });
				return;
			}
			updateProjectEdit({ picking: false, paths: [...current.paths, value.path],
				primary: current.primary || value.path,
				tickets: [...current.tickets.filter((entry) => entry.path !== value.path), { path: value.path, ticket: value.ticket }] });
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

		function ProjectFolderRow({ path, primary, busy, editable, t }) {
			const parts = path.split(/[\\/]/).filter(Boolean);
			const name = parts.at(-1) ?? path;
			return h("div", { className: "dsm-project-folder", "data-primary": primary ? "true" : void 0 },
				h("span", { className: "dsm-project-folder-icon", "aria-hidden": "true" }, h(primitives.IconFolderOpenRegular, { size: 14 })),
				h("span", { className: "dsm-project-folder-text", title: path },
					h("span", { className: "dsm-project-folder-name" }, name),
					parts.length > 1 && h("span", { className: "dsm-project-folder-path" }, path.slice(0, path.lastIndexOf(name)).replace(/[\\/]+$/, ""))),
				h("span", { className: "dsm-project-folder-actions" },
					primary ? h("span", { className: "dsm-project-badge" }, t("project.primary")) : h("button", {
						type: "button", className: "dsm-project-promote", disabled: busy,
						onClick: () => updateProjectEdit({ primary: path, error: null })
					}, t("project.setPrimary")),
					editable && h("button", {
						type: "button", className: "dsm-icon-button", disabled: busy,
						"aria-label": t("project.removeFolder"), title: t("project.removeFolder"),
						onClick: () => {
							const current = projectEditRequest;
							if (current === null) return;
							const paths = current.paths.filter((entry) => entry !== path);
							updateProjectEdit({ paths, primary: current.primary === path ? paths[0] ?? "" : current.primary, error: null });
						}
					}, h(primitives.IconCloseFillRegular, { size: 12 }))));
		}

		function ProjectEditForm({ request, t }) {
			const busy = request.busy || request.picking;
			const creating = request.mode === "create";
			const ready = creating ? request.access === "ready" : request.access === "ready" || request.access === "unsupported";
			const editable = request.access === "ready";
			const defaultName = defaultProjectName(request);
			const canSave = ready && !busy && Boolean(request.primary) && Boolean(request.name.trim() || defaultName);
			const close = () => { if (!request.busy && !request.confirmRemove) closeProjectEdit(); };
			const rows = request.paths.map((path) => h(ProjectFolderRow, {
				key: path, path, primary: path === request.primary, busy, editable, t
			}));
			rows.push(h("button", {
				key: "add", type: "button", className: "dsm-project-add",
				disabled: busy || request.access === "loading" || !request.canAdd,
				title: t(request.canAdd ? "project.accessAddTitle" : "project.accessUnavailable"),
				onClick: () => void addProjectFolder(t)
			}, h(primitives.IconPlusOutlineRegular, { size: 16 }), h("span", null, t(request.picking ? "project.adding" : "project.accessAdd"))));
			const modal = h(primitives.Modal, {
				open: true,
				onClose: close,
				closeLabel: t("close"),
				title: t(creating ? "project.createTitle" : "project.editTitle"),
				className: "dsm-project-modal",
				footer: h(Fragment, null,
					!creating && h(primitives.Button, {
						variant: "ghost", className: "dsm-project-remove-local", disabled: busy || !ready,
						onClick: () => updateProjectEdit({ confirmRemove: true, removeError: null, error: null })
					}, t("project.removeLocal")),
					h(primitives.Button, { variant: "ghost", disabled: request.busy, onClick: close }, t("project.cancel")),
					h(primitives.Button, { variant: "primary", disabled: !canSave, onClick: () => void saveProjectEdit(t) },
						t(creating ? request.busy ? "project.creating" : "project.create" : request.busy ? "project.saving" : "project.save"))),
				children: [h("label", { key: "name" },
					h("span", { className: "dsm-project-label dsm-project-name-label" }, t(creating ? "project.nameOptional" : "project.name")),
					h("span", { className: "dsm-project-name-field" },
					h("span", { className: "dsm-project-name-icon", "aria-hidden": "true" }, h(primitives.IconFolderOpenRegular, { size: 14 })),
					h("input", {
						className: "dsm-project-input", value: request.name, maxLength: 120, spellCheck: false,
						placeholder: creating ? defaultName || t("project.namePlaceholder") : void 0,
						disabled: busy, autoFocus: creating,
						onChange: (event) => updateProjectEdit({ name: event.target.value }),
						onBlur: (event) => {
							if (creating && event.target.value !== "" && event.target.value.trim() === "") updateProjectEdit({ name: "" });
						}
					}))), h("div", { className: "dsm-project-field", key: "folders" },
					h("span", { className: "dsm-project-label" }, t("project.folders")),
					h("div", { className: "dsm-project-folder-list", "aria-busy": request.access === "loading" }, rows)),
					request.error !== null && h("div", {
						className: "dsm-error-text", role: "alert", key: "error"
					}, t("project.failedWith", { message: request.error }))]
			});
			if (!creating && request.confirmRemove === true) {
				return h(Fragment, null, modal, h(ProjectRemoveConfirm, { request, t }));
			}
			return modal;
		}

		/** Confirmation modal stacked above the edit dialog before a project is removed. */
		function ProjectRemoveConfirm({ request, t }) {
			const busy = request.busy;
			const close = () => {
				if (!busy) updateProjectEdit({ confirmRemove: false, removeError: null });
			};
			return h(primitives.Modal, {
				open: true,
				onClose: close,
				closeLabel: t("close"),
				title: t("project.removeTitle", { name: request.title || request.name || "" }),
				description: t("project.removeDesc"),
				className: "dsm-project-confirm-modal",
				footer: h(Fragment, null,
					h(primitives.Button, { variant: "outline", disabled: busy, onClick: close }, t("project.cancel")),
					h(primitives.Button, { variant: "outline", className: "dsm-project-remove-confirm", disabled: busy, onClick: () => void removeProjectFromEdit(t) },
						h("span", { className: "dsm-danger-label" }, t(busy ? "project.removing" : "project.removeConfirm")))),
				children: request.removeError === null ? null : h("div", {
					className: "dsm-error-text", role: "alert"
				}, t("project.failedWith", { message: request.removeError }))
			});
		}

		/** Overlay host for the edit dialog: renders nothing while no dialog is open. */
		function ProjectEditDialog({ t }) {
			const request = React.useSyncExternalStore(subscribeProjectEdit, readProjectEdit, readProjectEdit);
			if (request === null) return null;
			return h(ProjectEditForm, { key: request.mode === "create" ? "create" : request.workspaceId, request, t });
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
				title: remove ? t("project.removeTitle", { name: request.title }) : t("project.archiveTitle"),
				description: remove ? t("project.removeDesc") : t("project.archiveDesc", {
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
		 * Wire the project row's ⋯ button and the open-menu highlight.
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
			 * Redraw the decoration: the open-menu highlight. Idempotent — the observer fires for its own attribute
			 * change, so a second run must change nothing and settle.
			 */
			const sync = () => {
				const enabled = itemSettings.projectMenu !== false;
				const rows = typeof document.querySelectorAll === "function" ? document.querySelectorAll(WORKSPACE_ROW_SELECTOR) : [];
				for (const row of rows) {
					if (row === null || typeof row !== "object") continue;
					const key = typeof row.getAttribute === "function" ? row.getAttribute("data-row-key") ?? "" : "";
					const workspaceId = key.slice("workspace:".length);
					const open = enabled && projectMenuRequest !== null && projectMenuRequest.workspaceId === workspaceId;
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
			const unsubscribes = [subscribeItems(schedule), subscribeProjectMenu(schedule)];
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
				/* Drop the highlight so an unloaded plugin leaves the row exactly as the kernel drew it. */
				if (typeof document.querySelectorAll === "function") {
					for (const row of document.querySelectorAll(WORKSPACE_ROW_SELECTOR)) {
						if (row === null || typeof row !== "object") continue;
						if (typeof row.removeAttribute === "function") row.removeAttribute(PROJECT_OPEN_MARKER);
					}
				}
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
					cwd: typeof row.cwd === "string" ? row.cwd : "",
					running: row.running === true
				});
			}
			return rows;
		}

		function projectName(project) {
			const title = project.title || project.path || project.workspaceId;
			if (title !== "default-workspace") return title;
			return pluginCtx?.locale?.bind?.("workspace")?.("workspace.defaultName") || title;
		}

		function projectFolderName(project) {
			return typeof project.path === "string" ? project.path.split(/[\\/]/).filter(Boolean).at(-1) ?? "" : "";
		}

		/** Keep the normal labels short, disambiguating identical titles with their folder or stable id. */
		function projectLabel(project, projects) {
			const name = projectName(project);
			const matches = projects.filter(item => projectName(item) === name);
			if (matches.length === 1) return name;
			const folder = projectFolderName(project);
			if (folder && matches.filter(item => projectFolderName(item) === folder).length === 1) {
				return folder === name ? name : `${name} · ${folder}`;
			}
			return `${name} · ${project.workspaceId}`;
		}

		function movableSession(id, projects) {
			const row = sessionsList?.getSnapshot?.()?.byId?.[id];
			if (!row || row.blank === true || row.origin === "subagent" || archivedSnapshot().has(id)) return;
			const workspace = projects.find(project => project.sessionIds?.includes(id));
			return { running: row.running === true, workspace };
		}

		const TRANSFER_ERRORS = {
			"selection-changed": "relink.changed", "transfer-running": "relink.running", "transfer-busy": "relink.transferBusy",
			"transfer-failed": "relink.transferFailed", "transfer-recovery-failed": "relink.recoveryFailed",
			"transfer-unsupported": "relink.transferUnsupported", "not-authorized": "relink.transferDenied"
		};
		const movingSessions = new Set();
		async function moveOne(sessionId, workspaceId, sourceId, menus, t) {
			if (movingSessions.has(sessionId)) return;
			const projects = workspaceViews();
			const project = projects.find(item => item.workspaceId === workspaceId);
			const session = movableSession(sessionId, projects);
			if (!project || !session || session.workspace?.workspaceId !== sourceId || workspaceId === sourceId) return menus.notify(t("relink.changed"));
			if (session.running) return menus.notify(t("relink.running"));
			const remote = sessionMenuRemote;
			const method = sourceId === void 0 ? "moveToProject" : "transferSessionToProject";
			if (typeof remote?.[method] !== "function") return menus.notify(t("relink.unavailable"));
			movingSessions.add(sessionId);
			try {
				const { ok, value, message } = await callHost(() => sourceId === void 0
					? remote.moveToProject([sessionId], workspaceId)
					: remote.transferSessionToProject(sessionId, sourceId, workspaceId));
				if (ok && value?.ok === true && value.linked === 1) {
					menus.notify(t("relink.moved", { name: projectLabel(project, workspaceViews()) }), true);
				} else {
					const key = sourceId === void 0 ? void 0 : TRANSFER_ERRORS[value?.code];
					const reason = key ? t(key) : value?.skipped ? t("relink.running") : message || businessFailure(value, t);
					menus.notify(reason || t("relink.failedShort"));
				}
			} finally {
				movingSessions.delete(sessionId);
			}
		}

		/** Native submenus own hover, keyboard navigation, viewport bounds and dismissal. */
		function installMoveMenu(ctx) {
			const menus = ctx.get("contextMenus");
			if (typeof menus?.register !== "function") return;
			const t = ctx.locale.bind(NS);
			return menus.register({
				id: "session-menu.move", target: "session", order: 510,
				observe: () => [workspacesList, sessionsList, ctx.locale].filter(source => typeof source?.subscribe === "function"),
				resolve: ({ sessionId }) => {
					const projects = workspaceViews();
					const session = movableSession(sessionId, projects);
					if (!session) return [];
					const sourceId = session.workspace?.workspaceId;
					// Detect environment support from the service, even if a cached row lacks its environment id.
					if (sourceId !== void 0 && typeof workspacesService?.environments?.getSnapshot !== "function" &&
						typeof session.workspace.defaultEnvironmentId !== "string") return [];
					const children = projects.filter(project => project.workspaceId !== sourceId).map(project => ({
						id: project.workspaceId, label: projectLabel(project, projects),
						run: () => moveOne(sessionId, project.workspaceId, sourceId, menus, t)
					}));
					if (session.running || !children.length) {
						children.splice(0, children.length, { id: "unavailable", disabled: true, label: t(session.running ? "relink.running" : sourceId === void 0 ? "relink.noProjects" : "relink.noOtherProjects") });
					}
					return [{ id: "move", label: t("menu.moveToProject"), icon: { key: "session-menu.project" }, children }];
				}
			});
		}

		/** Preselect only an unambiguous match for the common source directory. */
		function defaultRelinkTarget(sessions) {
			const folders = new Set(sessions.map((entry) => entry.cwd).filter((cwd) => cwd !== ""));
			if (folders.size !== 1) return "";
			const [folder] = [...folders];
			const matches = workspaceViews().filter(workspace => workspace.path === folder);
			return matches.length === 1 ? matches[0].workspaceId : "";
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
			return true;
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
		 * Hand the session ids and target workspace id to the host, then report the counts.
		 * @param t - the string function.
		 */
		async function saveRelink(t) {
			const request = relinkRequest;
			if (request === null || request.busy) return;
			if (!findWorkspace(request.target)) {
				updateRelink({ error: t("relink.noTarget") });
				return;
			}
			updateRelink({ busy: true, error: null });
			const remote = sessionMenuRemote;
			if (remote === void 0 || typeof remote.moveToProject !== "function") {
				updateRelink({ busy: false, error: t("relink.unavailable") });
				return;
			}
			const chosen = relinkChosen(request);
			if (chosen.length === 0) {
				updateRelink({ busy: false, error: t("relink.empty") });
				return;
			}
			const ids = chosen.map((entry) => entry.id);
			const result = await callHost(() => remote.moveToProject(ids, request.target));
			if (relinkRequest?.seq !== request.seq) return;
			if (!result.ok) {
				updateRelink({ busy: false, error: t("project.failedWith", { message: result.message }) });
				return;
			}
			const value = result.value;
			const linked = typeof value?.linked === "number" ? value.linked : 0;
			if (linked === 0) {
				const reason = value?.skipped ? t("relink.skipped", { n: value.skipped }) : businessFailure(value, t);
				updateRelink({ busy: false, error: reason === "" ? t("relink.failedShort") : t("project.failedWith", { message: reason }) });
				return;
			}
			const failed = typeof value.failed === "number" ? value.failed : 0;
			closeRelinkDialog();
			const notes = [t("relink.done", { linked })];
			if (failed) notes.push(t("relink.failed", { failed }));
			if (value.skipped) notes.push(t("relink.skipped", { n: value.skipped }));
			const menus = pluginCtx?.get?.("contextMenus");
			if (menus?.notify) menus.notify(notes.join(" · "), notes.length === 1);
			else showOpenFailure(notes.join(" · "));
		}

		/** One stranded session line inside the dialog. */
		function RelinkSessionRow({ entry, t }) {
			const label = entry.title !== "" ? entry.title : t("relink.untitled");
			return h("div", { className: "dsm-relink-row" }, h("span", { className: "dsm-relink-title" }, label), h("span", {
				className: "dsm-relink-path"
			}, entry.cwd !== "" ? entry.cwd : t("relink.noFolder")));
		}

		/** The bulk move dialog: the stranded rows and the target workspace. */
		function RelinkForm({ request, t }) {
			const workspaces = workspaceViews();
			const target = request.target;
			const known = workspaces.some((workspace) => workspace.workspaceId === target);
			const options = workspaces.map((workspace) => h("option", {
				key: workspace.workspaceId,
				value: workspace.workspaceId
			}, projectLabel(workspace, workspaces)));
			const chosen = relinkChosen(request);
			const sources = request.sources ?? [];
			const list = chosen.length === 0
				? [h("div", { className: "dsm-relink-empty" }, t("relink.empty"))]
				: chosen.map((entry) => h(RelinkSessionRow, { key: entry.id, entry, t }));
			const fields = [];
			fields.push(h("div", { className: "dsm-project-field", key: "source" }, h("span", {
					className: "dsm-project-label"
				}, t("relink.source")), h("select", {
					className: "dsm-project-input",
					value: request.source,
					disabled: request.busy,
					"aria-label": t("relink.source"),
					onChange: (event) => {
						const value = event.target.value;
						const match = defaultRelinkTarget(request.sessions.filter(entry => entry.cwd === value));
						updateRelink({ source: value, target: match || request.target, error: null });
					}
				}, [h("option", { key: "__all", value: RELINK_ALL_SOURCES }, t("relink.allSources", { n: request.sessions.length })), ...sources.map((entry) => h("option", {
					key: entry.cwd === "" ? "__none" : entry.cwd,
					value: entry.cwd
				}, `${entry.cwd !== "" ? entry.cwd : t("relink.noFolder")} · ${entry.count}`))])));
			fields.push(
				h("div", { className: "dsm-project-field", key: "list" }, h("span", { className: "dsm-project-label" }, t("relink.listTitle")), h("div", {
					className: "dsm-relink-list"
				}, list)),
				h("div", { className: "dsm-project-field", key: "target" }, h("span", { className: "dsm-project-label" }, t("relink.target")), h("select", {
					className: "dsm-project-input",
					value: known ? target : "",
					disabled: request.busy,
					"aria-label": t("relink.target"),
					onChange: (event) => updateRelink({ target: event.target.value, error: null })
				}, [h("option", { key: "", value: "" }, t(options.length ? "relink.choose" : "relink.noProjects")), ...options])));
			if (request.error !== null) {
				fields.push(h("div", { className: "dsm-error-text", role: "alert", key: "error" }, request.error));
			}
			return h(primitives.Modal, {
				open: true,
				onClose: () => { if (!request.busy) closeRelinkDialog(); },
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
					disabled: request.busy || chosen.length === 0 || !known,
					onClick: () => {
						void saveRelink(t);
					}
				}, request.busy ? t("relink.busy") : t("relink.confirmCount", { n: chosen.length }))),
				children: fields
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

			/** Match the workspace row buttons, using the theme sprite's regular-weight glyph. */
			const createButton = () => {
				const button = document.createElement("button");
				button.type = "button";
				button.className = RELINK_BUTTON_CLASS;
				button.title = t("relink.button");
				button.setAttribute("aria-label", button.title);
				button.setAttribute("aria-haspopup", "dialog");
				const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
				svg.setAttribute("width", "14");
				svg.setAttribute("height", "14");
				svg.setAttribute("aria-hidden", "true");
				const glyph = document.createElementNS(svg.namespaceURI, "use");
				glyph.setAttribute("href", `#${RELINK_ICON_ID}`);
				svg.appendChild(glyph);
				button.appendChild(svg);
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
				if (actions === null) return;
				const button = createButton();
				actions.appendChild(button);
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

		// #region Projectless New Session
		const CONTENT_FACTORY = "conversation.content";
		const CONTENT_MODULE = "@deepseek-ai/dsh-client-ui-conversation";
		const NO_PROJECT = "::session-menu:no-project";
		const ADD_PROJECT = "::session-menu:add-project";

		function ungroupedDraftPath(path) {
			return typeof path === "string" && /(?:^|[\\/])session-menu-ungrouped[\\/]session-[a-z\d_-]+[\\/]?$/i.test(path);
		}

		function HeroProjectPicker({ open, anchorRef, selectedId, onClose, onPick, onChooseNone, onCreate, enabled, withoutProject, projects, t }) {
			const [query, setQuery] = React.useState("");
			React.useEffect(() => { if (!open) setQuery(""); }, [open]);
			React.useEffect(() => {
				const button = anchorRef?.current;
				if (!button || selectedId !== void 0) return;
				button.setAttribute("data-dsm-project-placeholder", "");
				return () => button.removeAttribute("data-dsm-project-placeholder");
			}, [anchorRef, selectedId]);
			const term = query.trim().toLowerCase();
			const searchable = projects.filter(project => !term || `${projectName(project)} ${project.path ?? ""}`.toLowerCase().includes(term));
			const items = searchable.map(project => ({ id: project.workspaceId, label: projectLabel(project, projects), icon: h(primitives.IconFolderOpenRegular, { size: 16 }) }));
			const footer = [
				onCreate && { id: ADD_PROJECT, label: t("new.addProject"), icon: h(primitives.IconPlusOutlineRegular, { size: 16 }) },
				{ id: NO_PROJECT, label: t("new.withoutProject"), disabled: !enabled,
					icon: h(primitives.IconCloseFillRegular, { size: 14 }) }
			].filter(Boolean);
			return h(primitives.Menu, {
				open, anchor: null, anchorRef, items, footer, portal: true, maxVisibleRows: 6,
				search: { label: t("new.searchProjects"), value: query, onChange: setQuery, emptyMessage: t("new.noMatches"), skipAutoFocusOnTouch: true },
				selectedId: selectedId ?? (withoutProject ? NO_PROJECT : void 0),
				onSelect: id => {
					if (id === NO_PROJECT) {
						onClose();
						if (!withoutProject) onChooseNone();
					} else if (id === ADD_PROJECT) {
						onClose();
						onCreate?.();
					} else if (projects.some(project => project.workspaceId === id)) {
						onPick(id);
					}
				},
				onClose
			});
		}

		/** Adapt only the shipped main Conversation factory; its original composer owns all input and submission. */
		function installUngroupedConversations(ctx) {
			// 0.4 has no public input for an ungrouped blank. Preserve the original factory, its declarations and
			// injection (including the full draft mover), and restore the exact entry on disposal or replacement.
			const core = ctx.slots?._core;
			const sessions = ctx.get("sessions");
			const facade = ctx.get("uiWorkspace");
			const navigation = facade?.[Symbol.for("cordis.original")] ?? facade;
			const layout = ctx.get("layout");
			if (typeof core?.factory !== "function" || typeof core.subscribeFactory !== "function" ||
				typeof sessions?.create !== "function" || typeof sessions.using !== "function" ||
				typeof navigation?.startSession !== "function" || typeof navigation.openSession !== "function" ||
				typeof layout?.beginNavigation !== "function" || typeof primitives.Menu !== "function") return;

			const t = ctx.locale.bind(NS);
			const lifetime = new AbortController();
			const oldDescriptor = Object.getOwnPropertyDescriptor(navigation, "startSession");
			const originalStart = navigation.startSession;
			let entry, originalContent, wrappedContent;
			let lastDraft;
			let opening;
			const available = () => !lifetime.signal.aborted && entry?.component === wrappedContent &&
				wrappedContent !== void 0 && typeof sessionMenuRemote?.prepareUngroupedDirectory === "function";
			const notifyFailure = (error) => {
				const message = t("new.createFailed", { message: projectErrorText(error) });
				const menus = ctx.get("contextMenus");
				if (typeof menus?.notify === "function") menus.notify(message);
				else showOpenFailure(message);
			};

			function openWithoutProject(sourceId, moveDraft) {
				if (opening && !opening.signal.aborted) return opening.promise;
				const signal = AbortSignal.any([lifetime.signal, layout.beginNavigation()]);
				const request = { signal, promise: null };
				opening = request;
				request.promise = (async () => {
					try {
						const summary = sessions.list.getSnapshot().byId;
						const workspaceState = workspacesList?.getSnapshot?.();
						const draft = lastDraft ?? Object.keys(summary).find(id => (summary[id]?.retainedBy?.mainView ?? 0) > 0);
						const reusable = sourceId === void 0 && summary[draft]?.blank === true && ungroupedDraftPath(summary[draft]?.cwd) &&
							!summary[draft]?.running && !workspaceState?.archivedSessionIds?.includes(draft) &&
							!workspaceState?.items?.some(item => item.sessionIds?.includes(draft));
						let id = reusable ? draft : void 0;
						if (id === void 0) {
							const remote = sessionMenuRemote;
							const result = await callHost(() => remote.prepareUngroupedDirectory());
							if (signal.aborted) return;
							if (!result.ok || result.value?.ok !== true || !ungroupedDraftPath(result.value.path)) {
								throw new Error(result.value?.error || t("new.unavailable"));
							}
							const preset = sourceId === void 0 ? void 0 : summary[sourceId]?.projectionValues?.agentPreset;
							id = await sessions.create({ cwd: result.value.path, ...(typeof preset === "string" ? { agentPreset: preset } : {}) });
						}
						if (signal.aborted) return;
					if (sourceId !== void 0 && sourceId !== id && typeof moveDraft === "function") {
							let opened = false;
							await sessions.using(id, { source: "workspaceOperation", facets: { conversation: true }, signal }, async reference => {
								await reference.ready;
								if (signal.aborted) return;
								moveDraft(id);
								navigation.openSession(id);
								opened = true;
							});
							if (!opened) return;
						} else navigation.openSession(id);
						lastDraft = id;
					} catch (error) {
						if (!signal.aborted) notifyFailure(error);
					} finally {
						if (opening === request) opening = void 0;
					}
				})();
				return request.promise;
			}

			function startSession(workspaceId, options) {
				if (workspaceId !== void 0 || options !== void 0 || !available()) return Reflect.apply(originalStart, this, arguments);
				void openWithoutProject();
			}

			function unpatchContent() {
				if (entry && entry.component === wrappedContent) entry.component = originalContent;
				entry = originalContent = wrappedContent = void 0;
			}
			function patchContent() {
				const candidate = core.factory(CONTENT_FACTORY);
				if (candidate === entry) return;
				unpatchContent();
				if (candidate?.module !== CONTENT_MODULE || candidate.scope !== "session-maybe" || typeof candidate.component !== "function" ||
					!Object.getOwnPropertyDescriptor(candidate, "component")?.writable ||
					!candidate.children?.["conversation.hero.workspace"] || !candidate.children?.["conversation.composer.bar"]) return;
				const Original = candidate.component;
			function ProjectlessContent(props) {
					if (typeof props.useSessions !== "function" || typeof props.useWorkspaces !== "function" ||
						typeof props.useComposerBlock !== "function" || typeof props.useRemoteAccess !== "function") return h(Original, props);
				const { sessionId, renderSlot, t: nativeT } = props;
				const [switchingFrom, setSwitchingFrom] = React.useState(null);
					const cwd = props.useSessions(list => list.byId[sessionId]?.cwd);
					const workspaceState = props.useWorkspaces(state => state);
					const block = props.useComposerBlock(value => value);
					const enabled = props.useRemoteAccess("session/create");
					if (props.variant !== "main" || !available()) return h(Original, props);
					const projects = workspaceState.items ?? [];
				const projectless = sessionId !== void 0 && ungroupedDraftPath(cwd) &&
						!projects.some(project => project.sessionIds?.includes(sessionId));
				const switching = switchingFrom?.sessionId === sessionId && switchingFrom !== null;
					return h(Original, {
						...props,
						t: (key, ...args) => key === "hero.chooseWorkspace" ? t("new.chooseProject") : nativeT(key, ...args),
					renderSlot: (slot, owner, options) => {
						if (slot === "conversation.composer.bar" && switching && owner.variant === "hero") {
							const reason = t("new.switching");
							return renderSlot(slot, { ...owner, blocked: { reason }, placeholder: reason }, options);
						}
							if (slot === "conversation.composer.bar" && projectless && owner.variant === "hero" && owner.disabled === true) {
								const { disabled, onRequestWorkspace, workspacePickerOpen, ...input } = owner;
								return renderSlot(slot, { ...input, blocked: block, placeholder: block?.reason ?? t("new.prompt") }, options);
							}
							if (slot === "conversation.hero.workspace") {
								return h(HeroProjectPicker, {
									...owner, projects, t, enabled,
									withoutProject: projectless,
									onChooseNone: () => {
										const switchRequest = { sessionId };
										setSwitchingFrom(switchRequest);
										void openWithoutProject(sessionId, props.moveDraft).finally(() => {
											setSwitchingFrom(current => current === switchRequest ? null : current);
										});
									},
									onCreate: createProjectSupported && itemSettings.projectMenu !== false ? () => {
										const signal = layout.beginNavigation();
										openProjectCreate(t, id => { if (!signal.aborted && !lifetime.signal.aborted) owner.onPick(id); });
									} : typeof navigation.pickDirectory !== "function" ? void 0 : () => {
										const signal = layout.beginNavigation();
										void navigation.pickDirectory().then(path => path && !signal.aborted ? workspacesService.create({ path }) : null)
											.then(project => { if (project && !signal.aborted && !lifetime.signal.aborted) owner.onPick(project.workspaceId); })
											.catch(error => {
												if (!signal.aborted && !lifetime.signal.aborted) showOpenFailure(t("project.failedWith", { message: projectErrorText(error) }));
											});
									}
								});
							}
							return renderSlot(slot, owner, options);
						}
					});
				}
				candidate.component = ProjectlessContent;
				entry = candidate;
				originalContent = Original;
				wrappedContent = ProjectlessContent;
			}
			if (!Reflect.defineProperty(navigation, "startSession", { value: startSession, configurable: true, writable: true, enumerable: oldDescriptor?.enumerable ?? false })) return;
			const unsubscribe = core.subscribeFactory(CONTENT_FACTORY, patchContent);
			patchContent();
			return () => {
				lifetime.abort();
				unsubscribe();
				unpatchContent();
				if (navigation.startSession === startSession) {
					if (oldDescriptor) Object.defineProperty(navigation, "startSession", oldDescriptor);
					else delete navigation.startSession;
				}
			};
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

		function projectAccessDescriptor(method, names) {
			const id = `${PKG}#${REMOTE_NS}/${method}`;
			return {
				id, service: REMOTE_NS, namespace: REMOTE_NS, method, invocation: { kind: "direct" },
				parameters: names.map((name) => ({ name, wire: name, source: "json", codec: strictCodec(`${id}:param:${name}`) })),
				result: strictCodec(`${id}:result`)
			};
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
				/* The probed IDE / editor / terminal catalog for "Open with a developer tool": no parameters. */
				id: `${PKG}#${REMOTE_NS}/workspaceApplications`,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: "workspaceApplications",
				invocation: { kind: "direct" },
				parameters: [],
				result: strictCodec(`${PKG}#${REMOTE_NS}/workspaceApplications:result`)
			}, {
				/* Parameter names match index.js's `openWorkspaceWith(path, application)` verbatim, in that order. */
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
				/* Reveal a path in the file manager; the parameter name matches index.js's `revealPath(path)`. */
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
			}, projectAccessDescriptor("moveToProject", ["sessionIds", "workspaceId"]),
			projectAccessDescriptor("transferSessionToProject", ["sessionId", "sourceWorkspaceId", "workspaceId"]),
			projectAccessDescriptor("projectDirectoryAccess", ["workspaceId"]),
			projectAccessDescriptor("pickProjectDirectory", ["workspaceId"]),
			projectAccessDescriptor("saveProjectEdit", ["workspaceId", "edit"]),
			projectAccessDescriptor("projectCreateAccess", []),
			projectAccessDescriptor("pickProjectCreateDirectory", []),
			projectAccessDescriptor("createProject", ["name", "edit"]),
			projectAccessDescriptor("prepareUngroupedDirectory", [])]
		};

		/** Incremented on every Remote mount and unmount: used to drop late mount results instead of writing back a stale handle. */
		let remoteGeneration = 0;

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
			createProjectSupported = false;
			if (sessionMenuRemote !== void 0 && typeof sessionMenuRemote.projectCreateAccess === "function") {
				try {
					const probe = await sessionMenuRemote.projectCreateAccess();
					if (generation === remoteGeneration) {
						createProjectSupported = probe?.ok === true && probe?.value?.ok === true && probe?.value?.canAdd === true;
					}
				} catch (_error) {
					createProjectSupported = false;
				}
			}
		}
		// #endregion

		// #region Plugin body
		/** The client services this plugin needs. */
		const inject = ["slots", "locale", "sessions", "workspaces", "remote"];

		/**
		 * Register the plugin: styles, strings, menu items, the in-row delete button, the delete dialog and the
		 * project / relink seats.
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

			ctx.effect(() => {
				sessionsList = ctx.get("sessions")?.list;
				workspacesList = ctx.get("workspaces")?.list;
				workspacesService = ctx.get("workspaces");
				if (typeof sessionsList?.subscribe !== "function" || typeof sessionsList?.getSnapshot !== "function") sessionsList = void 0;
				if (typeof workspacesList?.subscribe !== "function" || typeof workspacesList?.getSnapshot !== "function") workspacesList = void 0;
			}, `${PKG}: lists`);

			ctx.effect(() => {
				void mountRemote(ctx).then(() => loadHostPlatform());
				return () => {
					remoteGeneration += 1;
					sessionMenuRemote = void 0;
					createProjectSupported = false;
					hostPlatform = "";
					/* A remount may face another host, so the cached platform must not follow it. */
				};
			}, `${PKG}: remote`);
			ctx.inject?.(["uiWorkspace", "layout"], scope => {
				scope.effect(() => installUngroupedConversations(scope), `${PKG}: projectless sessions`);
			});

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

			// Desktop may load this bundle before the context menu service. Bind registration to that service's lifetime.
			if (typeof ctx.inject === "function") {
				ctx.inject(["contextMenus"], scope => {
					scope.effect(() => installMoveMenu(scope), `${PKG}: move menu`);
				});
			} else {
				ctx.effect(() => installMoveMenu(ctx), `${PKG}: move menu`);
			}
			ctx.slots.inject("contextMenu.icon", function* () {
				return ctx.slots.register({ name: "contextMenu.icon", key: "session-menu.project" }, primitives.IconFolderOpenRegular);
			});
			ctx.slots.inject("sidebar.workspaces.session.menu.item", function* () {
				yield ctx.slots.register({
					name: "sidebar.workspaces.session.menu.item",
					id: "session-menu-copy",
					order: 500,
					locale: NS
				}, CopyMenuItem);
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
				}, OpenWithMenuItem);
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

			ctx.effect(() => installProjectMenu(ctx), `${PKG}: project menu`);

			ctx.effect(() => installCreateProject(ctx), `${PKG}: create project`);

			ctx.effect(() => installRelinkButton(ctx), `${PKG}: relink button`);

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
