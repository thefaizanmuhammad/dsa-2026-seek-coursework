// Each cover is a small, repeatable diagram printed on a tinted ground.
const palettes = [
  ['#c2ded8', '#155556', '#faf3d7', '#ef602d'],
  ['#f5d1ab', '#904623', '#fff4d6', '#e7612a'],
  ['#ccdcef', '#224e80', '#f9f3db', '#5c93bb'],
  ['#f4df9e', '#815420', '#fff9d9', '#ed6734'],
  ['#dad1e8', '#604879', '#fff9e7', '#9672aa'],
  ['#cedfc1', '#366346', '#fff6dd', '#80a261'],
]
export default function Cover({ id }: { id: number }) {
  const type = (1008 - (id % 12)) % 6
  const [paper, ink, light, accent] = palettes[type]
  const points = [
    [24, 102],
    [62, 45],
    [94, 118],
    [134, 76],
    [177, 26],
    [205, 103],
    [256, 53],
    [286, 127],
    [137, 156],
    [4, 8],
    [235, 163],
    [80, -12],
    [175, 120],
  ]
  return (
    <svg
      className="cover"
      viewBox="0 0 300 150"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="300" height="150" fill={paper} />
      <g stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
        {type === 0 && (
          <>
            {[
              [0, 1],
              [0, 2],
              [1, 2],
              [1, 3],
              [1, 9],
              [1, 11],
              [2, 3],
              [2, 8],
              [3, 4],
              [3, 5],
              [3, 8],
              [4, 6],
              [4, 5],
              [4, 11],
              [5, 6],
              [5, 7],
              [5, 10],
              [6, 7],
              [8, 12],
              [3, 12],
              [5, 12],
              [12, 10],
              [0, 9],
            ].map(([a, b]) => (
              <line
                key={a + '-' + b}
                x1={points[a][0]}
                y1={points[a][1]}
                x2={points[b][0]}
                y2={points[b][1]}
              />
            ))}
            {points.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={[7, 12, 10, 16, 9, 12, 8][i % 7]}
                fill={i === 3 ? accent : [ink, light, ink][i % 3]}
              />
            ))}
          </>
        )}
        {type === 1 && (
          <>
            <g fill="none">
              {[0, 1, 2, 3, 4].map((i) => (
                <path
                  key={i}
                  d={
                    [
                      'M150 33V46H86V76 M150 46H214V76',
                      'M86 76V94H48V121 M86 94H124V121',
                      'M214 76V94H176V121 M214 94H252V121',
                    ][i]
                  }
                />
              ))}
            </g>
            {[
              [150, 28],
              [86, 73],
              [214, 73],
              [48, 120],
              [124, 120],
              [176, 120],
              [252, 120],
            ].map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={i === 0 ? 16 : 13}
                fill={[accent, ink, light, light, accent, ink, light][i]}
              />
            ))}
          </>
        )}
        {type === 2 && (
          <g transform="translate(149 75)">
            <g transform="matrix(1 .42 -1 .42 0 -50)">
              {Array.from({ length: 16 }, (_, i) => (
                <g
                  key={i}
                  transform={
                    'translate(' +
                    (i % 4) * 31 +
                    ' ' +
                    Math.floor(i / 4) * 31 +
                    ')'
                  }
                >
                  <path d="M0 0V17H17L30 30H0V0H30V30L17 17" fill={ink} />
                  <path d="M0 0L14 -14H44V16L30 30H0Z" fill={accent} />
                  <rect
                    x="14"
                    y="-14"
                    width="30"
                    height="30"
                    fill={[1, 6, 8, 14].includes(i) ? ink : light}
                  />
                  <path d="M14 16L0 30" />
                </g>
              ))}
            </g>
          </g>
        )}
        {type === 3 &&
          Array.from({ length: 14 }, (_, i) => (
            <rect
              key={i}
              x={26 + 18 * i}
              y={
                131 -
                [38, 73, 27, 51, 88, 106, 56, 82, 36, 68, 97, 44, 62, 22][i]
              }
              width="12"
              height={
                [38, 73, 27, 51, 88, 106, 56, 82, 36, 68, 97, 44, 62, 22][i]
              }
              fill={[light, ink, accent][i % 3]}
            />
          ))}
        {type === 4 &&
          Array.from({ length: 17 }, (_, i) => (
            <ellipse
              key={i}
              cx="150"
              cy="75"
              rx="104"
              ry="42"
              transform={'rotate(' + (i - 8) * 4 + ' 150 75)'}
              fill="none"
            />
          ))}
        {type === 5 &&
          Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x={55 + 10 * i}
              y={106 - 16 * i}
              width="140"
              height="18"
              rx="3"
              fill={[ink, light, accent][i % 3]}
            />
          ))}
      </g>
    </svg>
  )
}
