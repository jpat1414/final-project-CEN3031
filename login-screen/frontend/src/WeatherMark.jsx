import React from 'react';
// The sun is painted first; the closed, opaque cloud path sits in front.
export default function WeatherMark({ className = '' }) {
  return <svg className={className} viewBox="0 0 160 130" fill="none" aria-hidden="true">
    <g stroke="#E6C571" strokeWidth="4" strokeLinecap="round">
      <circle cx="106" cy="45" r="23" fill="#FFF9E9"/>
      <path d="M106 9V2M132 19l6-6M143 45h9M132 71l6 6M80 19l-6-6"/>
    </g>
    <path d="M35 113C20 113 10 103 10 90C10 77 20 67 34 67C37 48 51 37 67 37C85 37 99 49 102 65C119 63 134 75 134 90C134 104 124 113 109 113Z" fill="white" stroke="#78A9C7" strokeWidth="4" strokeLinejoin="round"/>
  </svg>;
}
