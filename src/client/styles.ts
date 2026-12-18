/** Theme-token styles for the Study Buddy workbench. No literal colors. */
export const BUDDY_CSS = `
.sb-page{display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:14px;line-height:1.6;font-family:var(--dsw-font-family)}
.sb-tabs{display:flex;gap:2px;padding:8px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none;flex-wrap:wrap;row-gap:4px}
.sb-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column}
.sb-center{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:32px;text-align:center;color:var(--dsw-alias-label-tertiary)}
.sb-toolbar{display:flex;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none;flex-wrap:wrap}
.sb-spacer{flex:1}
.sb-chat{display:flex;flex-direction:column;height:100%;min-height:0}
.sb-source{display:flex;flex-wrap:nowrap;gap:8px;align-items:center;min-width:0;overflow:hidden;padding:6px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);flex:none}
.sb-source>*{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-source>.sb-tag{display:inline-block;max-width:100%}
.sb-source-link{flex:0 1 auto;overflow:hidden;text-overflow:ellipsis}
.sb-source-link{font:inherit;color:var(--dsw-alias-label-secondary);background:none;border:0;cursor:pointer;padding:0;text-align:left}
.sb-source-link:hover{color:var(--dsw-alias-label-primary);text-decoration:underline;text-underline-offset:3px}
.sb-source-lag{color:var(--dsw-alias-state-warn-primary);flex:none}
.sb-path{display:flex;flex-wrap:nowrap;gap:4px;align-items:center;min-width:0;overflow:hidden;padding:4px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);font-size:12px;line-height:18px;flex:none}
.sb-path-item{color:var(--dsw-alias-label-secondary);background:none;border:none;cursor:pointer;padding:2px 4px;border-radius:var(--dsw-radius-sm);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto}
.sb-path-item:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.sb-path-item[data-current="true"]{color:var(--dsw-alias-label-primary);font-weight:600}
.sb-path-sep{color:var(--dsw-alias-label-tertiary);flex:none}
.sb-path-root{font-size:12px;color:var(--dsw-alias-label-tertiary);padding:2px 4px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto}
.sb-path>*{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-path-siblings{flex:none;margin-left:auto;display:inline-flex;align-items:center;gap:2px}
.sb-chat-body{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.sb-tree{position:relative;flex:1;min-height:0;overflow:hidden;background-image:radial-gradient(color-mix(in srgb, var(--dsw-alias-border-l2) 70%, transparent) 1px, transparent 1px);background-size:16px 16px;cursor:grab}
.sb-tree:active{cursor:grabbing}
.sb-tree-canvas{position:absolute;left:0;top:0;transform-origin:0 0;user-select:none;will-change:transform}
.sb-nodecard{position:absolute;display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill);cursor:pointer;box-sizing:border-box;overflow:hidden;transition:border-color 120ms ease,box-shadow 120ms ease;touch-action:none}
.sb-nodecard:hover{border-color:var(--dsw-alias-border-l4)}
.sb-nodecard[data-active="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2)}
.sb-nodecard[data-root="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2);cursor:default}
.sb-nodecard[data-root="true"]:hover{border-color:var(--dsw-alias-border-selected)}
.sb-nodecard[data-dragging="true"]{cursor:grabbing;box-shadow:var(--dsw-elevation-panel);z-index:5}
.sb-nodecard[data-organize="true"]{border-color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-card-fill))}
.sb-nodecard[data-organize="true"]:hover{border-color:var(--dsw-alias-state-warn-primary)}
.sb-nodecard[data-organize="true"][data-active="true"],.sb-nodecard[data-organize="true"][data-root="true"]{border-color:var(--dsw-alias-border-selected);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-bg-layer-2))}
.sb-nodecard-time{flex:none;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary)}
.sb-nodecard-actions{display:flex;gap:2px}
.sb-nodecard-head .sb-nodecard-actions{margin-left:auto;flex:none}
.sb-nodecard-actions .sb-iconbtn{width:18px;height:18px;font-size:12px;line-height:1}
/* In the embedded side-question chat earlier turns keep their side-ask action visible (no hover hunt). */
[data-conversation-variant="embedded"] [data-actions-reveal="hover"] [data-clock="end"]{opacity:1}
.sb-nodecard-head{display:flex;gap:6px;align-items:flex-start}
.sb-nodecard-title{font-weight:600;font-size:13px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;flex:1}
.sb-nodecard-excerpt{font-size:11px;color:var(--dsw-alias-label-tertiary);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sb-nodecard-meta{display:flex;gap:6px;align-items:center;font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:auto}
.sb-nodecard-toggle{display:inline-flex;align-items:center;gap:2px;margin-left:auto;border:0;background:none;padding:1px 4px;border-radius:var(--dsw-radius-sm);font:inherit;color:var(--dsw-alias-label-tertiary);cursor:pointer}
.sb-nodecard-toggle:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.sb-treerow{position:absolute;display:flex;align-items:center;justify-content:center;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-full);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:1;white-space:nowrap;overflow:hidden;padding:0 4px;user-select:none;pointer-events:none}
.sb-turnnode{position:absolute;display:flex;flex-direction:column;gap:2px;box-sizing:border-box;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill);cursor:default;overflow:hidden;touch-action:none;transition:border-color 120ms ease}
.sb-turnnode[role="button"]{cursor:pointer}
.sb-turnnode:hover{border-color:var(--dsw-alias-border-l4)}
.sb-turnnode[data-open="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2)}
.sb-turnnode[role="button"]:focus-visible{outline:2px solid var(--dsw-alias-border-selected);outline-offset:1px}
.sb-turnnode-head{display:flex;align-items:center;gap:4px;min-width:0}
.sb-turnnode-label{flex:none;font-size:10px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.sb-turnnode-count{display:inline-flex;align-items:center;gap:1px;font-size:10px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.sb-turnnode-count svg{flex:none}
.sb-turnnode-question{font-size:12px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-primary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sb-turnnode-empty{font-weight:400;color:var(--dsw-alias-label-tertiary)}
.sb-turnnode-jump{position:absolute;top:4px;right:4px;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:none;border-radius:var(--dsw-radius-sm);background:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1;cursor:pointer;padding:0}
.sb-turnnode-jump:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.sb-turnnode-head{padding-right:18px}
.sb-zoom-label{font-size:12px;color:var(--dsw-alias-label-tertiary);min-width:40px;text-align:center;font-variant-numeric:tabular-nums}
.sb-tree-toolbar{gap:4px}
.sb-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:none;border-radius:var(--dsw-radius-sm);background:none;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:0}
.sb-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.sb-toolbar-flat{border-top:none;border-bottom:1px solid var(--dsw-alias-border-l2)}
.sb-notes{display:flex;flex-direction:column;height:100%;min-height:0}
.sb-notes-body{flex:1;min-height:0;display:flex;flex-direction:column}
.sb-notes-list{flex:none;max-height:34%;overflow:auto;border-bottom:1px solid var(--dsw-alias-border-l2);padding:6px}
.sb-notes-preview{flex:1;min-height:0;overflow:auto;padding:12px 16px}
.sb-notes-preview-bar{display:flex;flex-wrap:wrap;gap:4px;padding-bottom:8px;margin-bottom:8px;border-bottom:1px solid var(--dsw-alias-border-l2)}
.sb-markdown{font-size:14px;line-height:1.7}
.sb-version{display:flex;gap:8px;align-items:center;width:100%;padding:7px 10px;border-radius:var(--dsw-radius-sm);cursor:pointer;border:1px solid transparent;background:none;color:inherit;text-align:left;font:inherit}
.sb-version:hover{background:var(--dsw-alias-interactive-bg-hover)}
.sb-version[data-active="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2)}
.sb-version-time{font-size:12px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sb-placeholder{padding:12px;font-size:12px;color:var(--dsw-alias-label-tertiary)}
.sb-warning{padding:4px 12px;color:var(--dsw-alias-state-warn-primary);font-size:12px;flex:none}
.sb-error{padding:4px 12px;color:var(--dsw-alias-state-error-primary);font-size:12px}
.sb-settings{display:flex;flex-direction:column;gap:18px;padding:16px;overflow:auto}
.sb-section{display:flex;flex-direction:column;gap:10px;padding-bottom:16px;border-bottom:1px solid var(--dsw-alias-border-l2)}
.sb-section-title{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.sb-field{display:flex;flex-direction:column;gap:6px}
.sb-field-head{display:flex;gap:8px;align-items:center}
.sb-field-label{font-size:13px;font-weight:600}
.sb-field-hint{font-size:12px;color:var(--dsw-alias-label-tertiary)}
.sb-textarea{width:100%;box-sizing:border-box;font:inherit;font-size:13px;line-height:1.6;padding:8px;border-radius:var(--dsw-radius-sm);border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);resize:vertical}
.sb-textarea:focus{outline:none;border-color:var(--dsw-alias-border-selected)}
.sb-template{display:flex;gap:10px;min-height:260px}
.sb-template-list{flex:none;width:200px;display:flex;flex-direction:column;gap:2px;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);padding:4px}
.sb-template-row{display:flex;flex-direction:column;gap:2px;align-items:flex-start;text-align:left;padding:6px 8px;border:1px solid transparent;border-radius:var(--dsw-radius-sm);background:none;color:inherit;cursor:pointer;font:inherit}
.sb-template-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.sb-template-row[data-active="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2)}
.sb-template-name{font-size:12px;font-weight:600;font-family:var(--dsw-font-family-mono,monospace)}
.sb-template-purpose{font-size:11px;color:var(--dsw-alias-label-tertiary)}
.sb-template-editor{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.sb-template-textarea{flex:1;min-height:220px;font-family:var(--dsw-font-family-mono,monospace);font-size:12px}
.sb-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:var(--dsw-radius-full);font-size:11px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
`
