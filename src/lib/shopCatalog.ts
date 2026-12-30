export const SHOP_ITEMS = [
 {id:"puff",title:"Puff",slot:"pet",amount:35,description:"A mint-colored companion."},
 {id:"ember",title:"Ember",slot:"pet",amount:50,description:"A warm little flame companion."},
 {id:"orbit",title:"Orbit",slot:"gear",amount:20,description:"Floating teal and gold gems."},
 {id:"comet",title:"Comet",slot:"hair",amount:25,description:"Bright teal and violet hair accents."},
 {id:"mantle",title:"Royal mantle",slot:"outfit",amount:40,description:"A purple mantle with gold trim."},
 {id:"peace-dove",title:"Peace Dove",slot:"pet",amount:35,description:"A white dove with delicate spread wings."},
 {id:"little-lamb",title:"Little Lamb",slot:"pet",amount:45,description:"A soft ivory lamb with little curled fleece."},
 {id:"desert-sparrow",title:"Desert Sparrow",slot:"pet",amount:40,description:"A tiny sand-colored sparrow."},
 {id:"olive-wreath",title:"Olive Wreath",slot:"hair",amount:25,description:"A leafy olive wreath with gold berries."},
 {id:"lily-crown",title:"Lily Crown",slot:"hair",amount:35,description:"Ivory blossoms with golden centers."},
 {id:"sapphire-band",title:"Sapphire Band",slot:"hair",amount:35,description:"A golden circlet set with blue gems."},
 {id:"jordan-blue",title:"Jordan Blue",slot:"outfit",amount:40,description:"A flowing blue woven mantle."},
 {id:"cedar-green",title:"Cedar Green",slot:"outfit",amount:40,description:"A forest-green mantle with leaf trim."},
 {id:"scarlet-sash",title:"Scarlet Sash",slot:"outfit",amount:45,description:"A crimson woven sash with gold edging."},
 {id:"dawn-rays",title:"Dawn Rays",slot:"gear",amount:30,description:"Warm golden rays around the hero."},
 {id:"bethlehem-star",title:"Bethlehem Star",slot:"gear",amount:40,description:"A brilliant eight-point star effect."},
 {id:"night-sky",title:"Night Sky",slot:"gear",amount:45,description:"A cluster of blue-violet stars."},
] as const;
export type ShopItem=typeof SHOP_ITEMS[number];
export const SHOP_CATEGORIES=[["All","All"],["pet","Pets"],["hair","Headwear"],["outfit","Mantles"],["gear","Effects"]] as const;
export type ShopCategory=typeof SHOP_CATEGORIES[number][0];
