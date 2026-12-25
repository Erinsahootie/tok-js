// Full Unicode 17 case mappings (Test262 String.prototype
// toUpperCase/toLowerCase): all scripts, ligatures and
// multi-char mappings, final sigma, Turkic locale.
function t(n,f){try{console.log(n,JSON.stringify(f()))}catch(e){console.log(n,"ERR",e.name,e.message)}}
t("ligatures",()=>"ﬀﬁﬂﬃﬄﬅﬆ".toUpperCase());
t("armenian lig",()=>"ﬓﬔﬕﬖﬗ".toUpperCase());
t("armenian",()=>"աբգ".toUpperCase()+"|"+"ԱԲԳ".toLowerCase());
t("georgian",()=>"აბგ".toUpperCase()+"|"+"ᲐᲑᲒ".toLowerCase());
t("cherokee",()=>"ᏸᏹ".toLowerCase()+"|"+"ꭰꭱ".toUpperCase());
t("deseret",()=>"𐐨𐐩".toUpperCase()+"|"+"𐐀𐐁".toLowerCase());
t("osage",()=>"𐓘𐓙".toUpperCase());
t("warang",()=>"𑢠𑢡".toUpperCase());
t("adlam",()=>"𞤢𞤣".toUpperCase());
t("medefaidrin",()=>"𖺠𖺡".toUpperCase());
t("fullwidth",()=>"ａｂｃ".toUpperCase()+"|"+"ＡＢＣ".toLowerCase());
t("circled",()=>"ⓐⓑ".toUpperCase());
t("roman",()=>"ⅫⅪ".toLowerCase());
t("sharp",()=>"ß".toUpperCase()+"|"+"ẞ".toLowerCase());
t("long s micro",()=>"ſµ".toUpperCase());
t("greek multi",()=>"ΐΰ".toUpperCase());
t("greek ypogegrammeni",()=>"ᾀᾁᾂ".toUpperCase());
t("sigma",()=>["ΟΣ".toLowerCase(),"ΟΣΑ".toLowerCase(),"Σ".toLowerCase(),"ßΣ".toLowerCase(),"ΑΣΑΣ".toLowerCase()]);
t("turkic",()=>["i".toLocaleUpperCase("tr"),"I".toLocaleLowerCase("tr"),"İ".toLocaleLowerCase("tr"),"ı".toLocaleUpperCase("tr")]);
t("dotted I default",()=>"İ".toLowerCase());
t("latin ext",()=>"āăąćĉ".toUpperCase()+"|"+"ĀĂĄĆĈ".toLowerCase());
t("cyrillic ext",()=>"ꙁꙃꙅ".toUpperCase());
t("glagolitic",()=>"ⰰⰱⰲ".toUpperCase());
t("coptic",()=>"ⲁⲃⲅ".toUpperCase());
t("old italic? no case",()=>"𐌀𐌁".toLowerCase());
t("titlecase digraph lower",()=>"ǅǈǋ".toLowerCase());
t("digraph upper",()=>"ǆǉǌ".toUpperCase());
t("locale upper default",()=>"ßﬀ".toLocaleUpperCase("en"));
t("ascii",()=>"Hello World 123!".toUpperCase()+"|"+"Hello World 123!".toLowerCase());
