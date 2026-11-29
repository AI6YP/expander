#!/usr/bin/env node

const getTop = ($) => `\
(kicad_pcb
	(version 20260206)
	(generator "pcbnew")
	(generator_version "10.0")
	(general
		(thickness 1.6)
		(legacy_teardrops no)
	)
	(paper "A4")
	(layers
		(0 "F.Cu" signal)
		(2 "B.Cu" signal)
		(9 "F.Adhes" user "F.Adhesive")
		(11 "B.Adhes" user "B.Adhesive")
		(13 "F.Paste" user)
		(15 "B.Paste" user)
		(5 "F.SilkS" user "F.Silkscreen")
		(7 "B.SilkS" user "B.Silkscreen")
		(1 "F.Mask" user)
		(3 "B.Mask" user)
		(17 "Dwgs.User" user "User.Drawings")
		(19 "Cmts.User" user "User.Comments")
		(21 "Eco1.User" user "User.Eco1")
		(23 "Eco2.User" user "User.Eco2")
		(25 "Edge.Cuts" user)
		(27 "Margin" user)
		(31 "F.CrtYd" user "F.Courtyard")
		(29 "B.CrtYd" user "B.Courtyard")
		(35 "F.Fab" user)
		(33 "B.Fab" user)
		(39 "User.1" user)
		(41 "User.2" user)
		(43 "User.3" user)
		(45 "User.4" user)
	)
	(setup
		(pad_to_mask_clearance 0)
		(allow_soldermask_bridges_in_footprints no)
		(tenting
			(front yes)
			(back yes)
		)
		(covering
			(front no)
			(back no)
		)
		(plugging
			(front no)
			(back no)
		)
		(capping no)
		(filling no)
		(pcbplotparams
			(layerselection 0x00000000_00000000_55555555_5755f5ff)
			(plot_on_all_layers_selection 0x00000000_00000000_00000000_00000000)
			(disableapertmacros no)
			(usegerberextensions no)
			(usegerberattributes yes)
			(usegerberadvancedattributes yes)
			(creategerberjobfile yes)
			(dashed_line_dash_ratio 12)
			(dashed_line_gap_ratio 3)
			(svgprecision 4)
			(plotframeref no)
			(mode 1)
			(useauxorigin no)
			(pdf_front_fp_property_popups yes)
			(pdf_back_fp_property_popups yes)
			(pdf_metadata yes)
			(pdf_single_document no)
			(dxfpolygonmode yes)
			(dxfimperialunits yes)
			(dxfusepcbnewfont yes)
			(psnegative no)
			(psa4output no)
			(plot_black_and_white yes)
			(sketchpadsonfab no)
			(plotpadnumbers no)
			(hidednponfab no)
			(sketchdnponfab yes)
			(crossoutdnponfab yes)
			(subtractmaskfromsilk no)
			(outputformat 1)
			(mirror no)
			(drillshape 1)
			(scaleselection 1)
			(outputdirectory "")
		)
	)
${$.body}
	(embedded_fonts no)
)
`;

const logo = (cfg) => {

const state = {
  scale: 1,
  x: 0, y: 0, // current position
  x1: 0, y1: 0, // midpoint position
  layer: 'Edge.Cuts',
  width: 0.1
};

const px = (v) => (state.scale * v).toFixed(4).toString(10);

const m = ($) => {
  if ($.layer !== undefined) state.layer = $.layer;
  if ($.width !== undefined) state.width = $.width;
	if ($.scale !== undefined) state.scale = $.scale;
  if ($.dx1 !== undefined) state.x1 = state.x + $.dx1;
  if ($.dy1 !== undefined) state.y1 = state.y + $.dy1;
  if ($.x1 !== undefined) state.x1 = $.x1;
  if ($.y1 !== undefined) state.y1 = $.y1;
  if ($.dx !== undefined) state.x += $.dx;
  if ($.dy !== undefined) state.y += $.dy;
  if ($.x !== undefined) state.x = $.x;
  if ($.y !== undefined) state.y = $.y;
};

const l = ($) => {
  const start = {x: state.x, y: state.y};
  m($);
  const end = {x: state.x, y: state.y};
  const res =  `\
	(gr_line
		(start ${px(start.x)} ${px(start.y)})
		(end ${px(end.x)} ${px(end.y)})
		(stroke
			(width ${state.width})
			(type default)
		)
		(layer "${state.layer}")
	)`;
  return res;
};

const a = ($) => {
  const start = {x: state.x, y: state.y};
  m($);
  const end = {x: state.x, y: state.y};
  const res = `\
	(gr_arc
		(start ${px(start.x)} ${px(start.y)})
		(mid ${px(state.x1)} ${px(state.y1)})
		(end ${px(end.x)} ${px(end.y)})
		(stroke
			(width ${state.width})
			(type default)
		)
		(layer "${state.layer}")
	)`;
  return res;
};

  return {m, l, a};
};

const main = async () => {
	const {m, l, a} = logo();
  m({scale: 1.27})
  const body = [];

	const nar = 0.6;

	m({x: nar, y: 0});
	// left edge
  for (let i = 0; i < 4; i++) {
    body.push(l({dy: 14}), l({dx: 3 - nar}), a({dy: 2, dx1: 1, dy1: 1}), l({dx: -3 + nar}));
  }
	body.push(l({dy: 14}));
	// bottom edge
	body.push(l({dx: 2 * 10 * 4 - 2 * nar}));

	m({x: nar, y: 0});
	// top edge
	body.push(l({dx: 2 * 10 * 4 - 2 * nar}));
	// right edge
	for (let i = 0; i < 4; i++) {
    body.push(l({dy: 14}), l({dx: -3 + nar}), a({dy: 2, dx1: -1, dy1: 1}), l({dx: 3 - nar}));
  }
	body.push(l({dy: 14}));

	// slots
	for (let i = 0; i < 4; i++) { // rows
		for (let j = 0; j < 7; j++) { // cols
			m({x: 7 + j * 10, y: 14 + i * 16});
			body.push(l({dx: 6}), a({dy: 2, dx1: 1, dy1: 1}), l({dx: -6}), a({dy: -2, dx1: -1, dy1: -1}));
		}
	}

  const output = getTop({body: body.join('\n')});
  console.log(output);
};

main();
