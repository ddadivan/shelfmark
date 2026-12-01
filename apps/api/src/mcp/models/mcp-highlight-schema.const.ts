/** JSON Schema of `McpHighlight` (`note` only appears for notes tokens). */
export const MCP_HIGHLIGHT_SCHEMA = {
  type: 'object',
  properties: {
    linkId: { type: 'string', description: 'Link id, for get_link' },
    linkTitle: { type: 'string' },
    linkUrl: { type: 'string' },
    text: { type: 'string', description: 'The highlighted passage' },
    createdAt: { type: 'string', description: 'ISO time the passage was highlighted' },
    note: { type: ['string', 'null'], description: 'Only when the token includes notes' },
  },
  required: ['linkId', 'linkTitle', 'linkUrl', 'text', 'createdAt'],
  additionalProperties: false,
} as const;
