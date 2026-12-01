import React from 'react';
import OriginalFooter from '../figma/Section200538';

// Reuse the original exported vector compositions, including the store badges.
const nodes = new Map();
function index(element) {
  if (!React.isValidElement(element)) return;
  if (element.props['data-node-id']) nodes.set(element.props['data-node-id'], element);
  React.Children.forEach(element.props.children, index);
}
index(OriginalFooter());
export function FigmaAsset({ id }) { return nodes.get(`20383:${id}`) || null; }
