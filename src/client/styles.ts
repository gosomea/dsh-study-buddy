/** Theme-token styles for the Study Buddy workbench. No literal colors. */
export const BUDDY_CSS = `
.sb-page{display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:14px;line-height:1.6;font-family:var(--dsw-font-family)}
.sb-tabs{display:flex;gap:2px;padding:8px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none;flex-wrap:wrap;row-gap:4px}
.sb-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column}
.sb-center{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:32px;text-align:center;color:var(--dsw-alias-label-tertiary)}
.sb-toolbar{display:flex;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none;flex-wrap:wrap}
.sb-spacer{flex:1}
.sb-chat{display:flex;flex-direction:column;height:100%;min-height:0}
.sb-source{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);font-size:12px;color:var(--dsw-alias-label-tertiary);flex:none}
.sb-source-link{font:inherit;color:var(--dsw-alias-label-secondary);background:none;border:0;cursor:pointer;padding:0;text-align:left}
.sb-source-link:hover{color:var(--dsw-alias-label-primary);text-decoration:underline;text-underline-offset:3px}
.sb-source-lag{color:var(--dsw-alias-state-warn-primary)}
.sb-path{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);font-size:12px;flex:none}
.sb-path-item{color:var(--dsw-alias-label-secondary);background:none;border:none;cursor:pointer;padding:2px 4px;border-radius:var(--dsw-radius-sm)}
.sb-path-item:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.sb-path-item[data-current="true"]{color:var(--dsw-alias-label-primary);font-weight:600}
.sb-path-sep{color:var(--dsw-alias-label-tertiary)}
.sb-chat-body{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.sb-nodebar{display:flex;gap:8px;align-items:center;padding:6px 12px;border-top:1px solid var(--dsw-alias-border-l2);flex:none}
.sb-nodebar-title{font-size:12px;color:var(--dsw-alias-label-secondary);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sb-tree{position:relative;flex:1;min-height:0;overflow:auto;padding:16px}
.sb-tree-inner{position:relative}
.sb-nodecard{position:absolute;display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill);cursor:pointer;box-sizing:border-box;overflow:hidden;transition:border-color 120ms ease}
.sb-nodecard:hover{border-color:var(--dsw-alias-border-l4)}
.sb-nodecard[data-active="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2)}
.sb-nodecard[data-onpath="true"]{border-color:var(--dsw-alias-border-l3)}
.sb-nodecard-title{font-weight:600;font-size:13px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sb-nodecard-excerpt{font-size:11px;color:var(--dsw-alias-label-tertiary);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sb-nodecard-meta{display:flex;gap:6px;align-items:center;font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:auto}
.sb-nodecard-actions{display:flex;gap:2px;margin-left:auto}
.sb-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:none;border-radius:var(--dsw-radius-sm);background:none;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:0}
.sb-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.sb-notes{display:flex;flex-direction:column;height:100%;min-height:0}
.sb-notes-list{flex:none;max-height:40%;overflow:auto;border-bottom:1px solid var(--dsw-alias-border-l2);padding:8px}
.sb-notes-preview{flex:1;min-height:0;overflow:auto;padding:16px}
.sb-version{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:var(--dsw-radius-sm);cursor:pointer;border:1px solid transparent}
.sb-version:hover{background:var(--dsw-alias-interactive-bg-hover)}
.sb-version[data-active="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-bg-layer-2)}
.sb-settings{display:flex;flex-direction:column;gap:16px;padding:16px;overflow:auto}
.sb-field{display:flex;flex-direction:column;gap:6px}
.sb-field-label{font-size:13px;font-weight:600}
.sb-field-hint{font-size:12px;color:var(--dsw-alias-label-tertiary)}
.sb-md{font-size:14px;line-height:1.7;white-space:pre-wrap;word-break:break-word}
.sb-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:var(--dsw-radius-full);font-size:11px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.sb-menu-item{display:block;width:100%;text-align:left;background:none;border:0;padding:6px 10px;border-radius:var(--dsw-radius-sm);font-size:13px;color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.sb-menu-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
`