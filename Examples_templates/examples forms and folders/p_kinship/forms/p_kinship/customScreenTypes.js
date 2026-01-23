define(['screenTypes','opendatakit','controller','backbone','jquery','underscore','handlebars','handlebarsHelpers'],
function(screenTypes,  opendatakit,  controller,  Backbone,  $,       _,           Handlebars, _hh) {
    /* global odkCommon */
    'use strict';
    verifyLoad('screens',
        ['screenTypes','opendatakit','controller','backbone','jquery','underscore','handlebars','handlebarsHelpers'],
        [screenTypes,   opendatakit,  controller,  Backbone,  $,       _,           Handlebars,  _hh]);

    screenTypes.sapiens = screenTypes.base.extend({
        type: "sapiens",
        screenOverflowClass: ".screen-overflow",
        templatePath: "templates/sapiens_screen.handlebars",
        current: 0,
        step: 100,
        maximum: 0,
        render: function(ctxt) {
            console.log("Loading Sapiens Custom screen");
            var that = this;

            try {
                var tmplt = that.template(that._renderContext);
                that.$el.html(tmplt);
                that.$el.attr('data-theme', that._renderContext.dataTheme);
                that.$el.attr('data-content-theme', that._renderContext.dataTheme);
                that.$el.attr('data-role','page');
                that.$el.attr('class','odk-page');
            } catch(e) {
                console.error("screens." + that.type + ".render.exception: " +
                                String(e) + ' px: ' + that.promptIdx);
                console.error(that);
                alert("Error in template.");
            }

            $.each(that.activePrompts, function(idx, prompt){
                prompt._render();
                if(!prompt.$el){
                    console.error("render px: " + that.promptIdx +
                        " Prompts must have synchronous render functions. " +
                        "Don't debounce them or launch async calls before el is set.");
                    console.error(prompt);
                    alert("Sub-prompt has not been rendered. See console for details.");
                }

            });


            that.$('.odk-container').find("div").each(function() {
                var t = this;
                var text = $(t).attr('field-name');
                for (var i = 0; i < that.activePrompts.length; i++) {
                    var prompt = that.activePrompts[i];
                    if (prompt.name === text) {
                        if (prompt.$el) {
                            $(t).html((prompt.$el).wrap("<div></div>"));
                        }
                        break;
                    }
                }

            });

            var screenOverflow = that.$(that.screenOverflowClass);
            if (screenOverflow.length > 0) {
                screenOverflow.css("overflow-x", "scroll");
            }

            ctxt.success();
        },
        afterRender: function() {
            var that = this;
            var setFocus = false;

            $.each(that.activePrompts, function(idx, prompt){
                prompt.afterRender();
            });

            if (that.$focusPromptTest !== null && that.$focusPromptTest !== undefined)
            {
                var focusElementAttr = {'id' : that.$focusPromptTest.attr('id'),
                                        'value' : that.$focusPromptTest.attr('value'),
                                        'name' : that.$focusPromptTest.attr('name')};

                var focusElementString = (that.$focusPromptTest.get(0).tagName).toLowerCase();
                for (var key in focusElementAttr) {
                    if (focusElementAttr[key]) {
                        focusElementString = focusElementString + "[" + key + "='" + focusElementAttr[key] + "']";
                        setFocus = true;
                    }
                }

                if (setFocus === true) {
                    odkCommon.log("D","screens.afterRender: focusElementString = " + focusElementString);
                    $(focusElementString).focus();
                }
            }

            if (that.focusScrollPos !== null && that.focusScrollPos !== undefined) {
                $(window).scrollTop(that.focusScrollPos);
            }
            if (that.horizontalFocusScrollPos !== null && that.horizontalFocusScrollPos !== undefined) {
                that.$(that.screenOverflowClass).scrollLeft(that.horizontalFocusScrollPos);
            }
        },
        configureRenderContext: function(ctxt) {
            var that = this;
            if ( that.activePrompts.length === 0 ) {
                ctxt.log('D','configureRenderContext.noActivePrompts.success');
                ctxt.success();
            } else {
                var onceCtxt = $.extend({}, ctxt, {
                    success:_.after(that.activePrompts.length, function() {
                        ctxt.log('D','configureRenderContext.onceCtxt.success');
                        ctxt.success();
                    }),
                    failure: _.once(function(m) {
                        ctxt.log('D','configureRenderContext.onceCtxt.failure');
                        ctxt.failure(m);
                    })
                });
                try {
                    // We do not support dependent default values within screen groups.
                    // If we are to do so, we will need to add code here to ensure
                    // their on activate functions are called in the right order.
                    _.each(that.activePrompts, function(prompt){
                        prompt.buildRenderContext(onceCtxt);
                    });
                    that._renderContext.prompts = that.activePrompts;
                } catch (ex) {
                    ctxt.log('E','screen.configureRenderContext.exception',
                        "exception: " + ex.message + " stack: " + ex.stack );
                    ctxt.failure({message: "Exception while initializing screen: " + ex.message});
                }
            }
        }
    })

});