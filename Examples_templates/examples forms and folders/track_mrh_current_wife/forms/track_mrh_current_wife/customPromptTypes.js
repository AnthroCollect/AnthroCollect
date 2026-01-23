/*  Omo Valley Custom Prompt Types version 0.5.4 */
define(['database','opendatakit', 'databaseUtils', 'controller','backbone','moment','formulaFunctions','handlebars','promptTypes','jquery','underscore','d3','handlebarsHelpers','combodate'],
    function(database,  opendatakit, databaseUtils,  controller,  Backbone,  moment,  formulaFunctions,  Handlebars,  promptTypes,        $,       _,           d3,   _hh) {
        
    // custom functions are placed under 'window' to be visible in calculates...
    // note that you need to be careful about naming -- should probably go somewhere else?
        window.is_finalized = function() {
            return ('COMPLETE' === database.getInstanceMetaDataValue('_savepoint_type'));
        };
    
        const _spcomplete = " AND _savepoint_type = 'COMPLETE'";
        function getPersonByPid(p_id, fnCallback) {
            if (!p_id)
                return console.debug("getPersonByPid called with undefined p_id - ignoring request");
            const where = `WHERE _id =  '${p_id}' ${_spcomplete}`;
            var cb = function (res) {
                if (Array.isArray(res) && res.length == 1) {
                    fnCallback(res[0]);
                } else {
                    console.error("Expected exactly 1 result; Got: " + (Array.isArray(res) ? res.length : '??? not an array'));
                    fnCallback(null);
                }
            }
            _getPersonsByArbitraryWhereStmt(where, cb);
        }
    
        function _getPersonsByArbitraryWhereStmt(whereStmt, fnCallback) {
            /*
                Helper function that returns an array of <person> based on the supplied where statement.
                An extra condition to ensure SavePointType == Complete is added
            */
            const cols = ['p_id', 'p_num', 'hh_id', 'hh_number', 'hh_hoh_male', 'hh_hoh_female', 'obsdate', 'clan', 'name_father', 'name_mother', 'names', 'other_clan', 'sex', 'dob', 'photo_uriFragment'];
            const select = "SELECT _id as p_id, " + cols.slice(1).join(', ');
            const from = "FROM [hh_person]";
            const order = "ORDER BY _id ASC";
            const sql = `${select} ${from} ${whereStmt} ${order};`
    
            var successFn = function (result) {
                var results = [];
                for (var row = 0; row < result.getCount(); row++) {
                    let r = {};
                    cols.forEach(fieldName => {
                        r[fieldName] = result.getData(row, fieldName);
                    });
                    results.push(r);
                }
                fnCallback(results);
                return;
            }
            runGenericSql(sql, successFn);
        }
        function runGenericSql(strSql, successCallback) {
            const failureFn = (errorMsg) => {
                console.error('Error while executing SQL:', strSql);
                console.error(errorMsg);
            }
            const successFn = (result) => {
                successCallback(result);
            }
            odkData.arbitraryQuery('hh_person', strSql, null, null, null, successFn, failureFn);
        }
        
        const select_person = promptTypes.input_type.extend({
            type: "string",    
            templatePath: '../config/assets/templates/select_person.handlebars',
            
            events: {
                "change select": "modification",
                "swipeleft .input-container": "stopPropagation",
                "swiperight .input-container": "stopPropagation",
                "focusout .input-container": "loseFocus",
                "focusin .input-container": "gainFocus"        
            },
    
            configureRenderContext: function(ctxt) {
                console.debug("Rendered select_person prompt");
                ctxt.success();
            },
    
            sameValue: function(ref, value) {
                return ref.valueOf() == value.valueOf();
            },
    
            validateValue: function(ctxt) {
                console.debug("validateValue called upon");
                
                // // Remove the iframe from the DOM, assuming 'iframe' is in scope
                console.debug("Removing iframe");
                if (iframe?.parentNode) iframe.parentNode.removeChild(iframe);
    
                console.debug("Clearing event handler");        
                window.removeEventListener('message', handleMessage, false);
    
                console.debug("Was there context: " , ctxt);
                return true; //TODO
            },
            
            afterRender: function(ctxt) {
                console.debug("After render called upon");  
                console.debug(this);     
                const selected_id = this.getValue();
                $("#select_person_inputfield").val(selected_id);
                if (this.renderContext?.data?.p_id == selected_id) {
                    $("#select_person_name").text(this.renderContext?.data?.p_names ?? null);
                } else if (!selected_id?.length) {
                    $("#select_person_name").text(null);
                } else {
                    $("#select_person_name").text('(loading...)');
                    setTimeout(() => {
                        getPersonByPid(selected_id, person => {
                            $("#select_person_name").text(person.names);
                        })
                    },50);
                    console.debug(`Unable to set person name just like that.. The id is ${selected_id} but I only remember the name of ${this.renderContext?.data?.p_id}`);
                }
    
            },
        });
    
        const rank_persons = promptTypes.input_type.extend({
            type: "string",    
            templatePath: '../config/assets/templates/rank_persons.handlebars',
            events: {
                "change select": "modification",
                "swipeleft .input-container": "stopPropagation",
                "swiperight .input-container": "stopPropagation",
                "focusout .input-container": "loseFocus",
                "focusin .input-container": "gainFocus"        
            },
            _protoDisplay: {
                invalid_value_message: "Ranking has changed and needs to be synchronized - please click 'Done'"
            },
            configureRenderContext: function(ctxt) {
                console.debug("Rendered select_person prompt");
                ctxt.success();
            },
    
            sameValue: function(ref, value) {
                return ref.valueOf() == value.valueOf();
            },
    
            validateValue: function() {
                if (window.__ranking_dirty) {
                    // inelegant way to force synchronization of the result in validateValue
                    console.debug("Ranking has changed and needs to be synchronized");
                    //alert("Ranking has changed and needs to be synchronized - please click 'Done'");
                    return false;
                } 
                
                // No more messages will be processed - remove the iframe and the event listener
                if (iframe?.parentNode) iframe.parentNode.removeChild(iframe);
                window.removeEventListener('message', window._ranker_handleMessage, false);
                
                console.debug("Results are clean and ready to be used:",  document.getElementById("theInputBox").value);        
                return true;
            },
            
            afterRender: function() {
                console.debug("After render called upon");  
                window.__ranking_dirty = false;
                const dbValue = this.getValue();
                //console.debug("Initiated with ranking value:", dbValue);
                document.getElementById("theInputBox").value = dbValue;
    
                //$("#select_person_inputfield").val(selected_id); //remove
                const p_id = this.renderContext?.data?.p_id;
                if (!p_id) {
                    const msg = "No p_id found in form data - this is necessary to identify the person performing the ranking";
                    console.error(msg);
                    return alert(msg);
                }
                
                const rankConfig = this.renderContext?.display?.ranking;
                if (!rankConfig) {
                    const msg = "No render context found - please add a columns: `display.ranking.age_min`, `display.ranking.age_max`, `display.ranking.sex`, `display.ranking.scope` to the Excel form spec";
                    console.error(msg);
                    return alert(msg);
                }
                
                const age_min = rankConfig.age_min;
                const age_max = rankConfig.age_max;
                const sex = rankConfig.sex;
                const scope = rankConfig.scope;
                if (!age_min || !age_max || !sex || !scope) {
                    const msg = "Missing required settings - please add a columns: `display.ranking.age_min`, `display.ranking.age_max`, `display.ranking.sex`, `display.ranking.scope` to the Excel form spec";
                    console.error(msg);
                    return alert(msg);
                }
                
                const promptText = this.renderContext?.display?.prompt?.text ?? "Please select the highest ranked person";
    
                window._ranker_handleMessage = function(event) {
                    const rankerSettings = {
                        source : "sapiens-survey-prompt" ,
                        msgType: 'init_ranker',
                        p_id,
                        age_min,
                        age_max,
                        sex,
                        scope,
                        dbValue,
                        promptText,
                    }
    
                    if (event.origin !== top.location.origin) return;
                    if (event?.data?.source !== "sapiens-survey-prompt") return;
                    
                    console.debug(event);
                    switch (event.data.msgType) {
                      case 'ranker_ready':                    
                        console.debug(`Iframe ready - Posting rankerSettings to ${iframe.src}`, rankerSettings);                                
                        iframe.contentWindow.postMessage(rankerSettings, iframe.src);
                        break;
                      case 'ranking_complete':
                        console.debug("Ranking complete");
                        break;
                      case 'ranking_changed':
                        console.debug("Ranking changed");
                        window.__ranking_dirty = true;
                        break;
                      case 'ranking_result':
                        console.debug("Ranking result");
                        var result = event.data?.result;
                        console.debug("Received result: ", result);
                        document.getElementById("theInputBox").value = result;
                        window.__ranking_dirty = false;
                        break;
                    }
                    
                },
                // Listen for messages from the iframe
                window.addEventListener('message', window._ranker_handleMessage, false);
                
            },
        });
    
        var adate = promptTypes.input_type.extend({
            type: "adate",
            asDate: null,
            unknownDay: false,
            unknownMonth: false,
            unknownYear: false,
            templatePath: '../config/assets/templates/adate.handlebars',
            
            events: {
                "change select": "modification",
                "swipeleft .input-container": "stopPropagation",
                "swiperight .input-container": "stopPropagation",
                "focusout .input-container": "loseFocus",
                "focusin .input-container": "gainFocus"        
            },
    
            configureRenderContext: function(ctxt) {
                var that = this;
                var renderContext = that.renderContext;
                //console.debug(renderContext);
                var startYear = 1900;
                if (renderContext.display.adate && renderContext.display.adate.fromYear) {
                    startYear = parseInt(renderContext.display.adate.fromYear, 10);
                }
                var endYear = new Date().getYear()+1900;
                if (renderContext.display.adate && renderContext.display.adate.toYear) {
                    endYear = parseInt(renderContext.display.adate.toYear, 10);
                }
                var dontknowLabel = "NS";
                renderContext.dayLabel = "Day";
                renderContext.monthLabel = "Month";
                renderContext.yearLabel = "Year"
                
                var days = Array.apply(null, {length: 32}).map(Number.call, Number).slice(1);
                days.unshift(dontknowLabel);
                days.unshift("");
                renderContext.days = days;
                
                var months = Array.apply(null, {length: 13}).map(Number.call, Number).slice(1);
                months.unshift(dontknowLabel);
                months.unshift("");
                renderContext.months = months;
                
                var years = [];
                for (var i = endYear; i >= startYear; i--) { years.push(i); }
                years.unshift(dontknowLabel);
                years.unshift("");
                renderContext.years = years;
                
                ctxt.success();
            
            },
            sameValue: function(ref, value) {
                return ref.valueOf() == value.valueOf();
            },
            validateValue: function() {
                console.debug("validateValue called upon");
                return true; //TODO
            },
            afterRender: function() {
                console.debug("After render called upon");
                var that = this;
                var thatValue = that.getValue();
                if (thatValue) {
                    that.setSelects(thatValue);
                }
            },
            beforeMove: function() {
                var that = this;
                return null;
            },   
            updateDateProps: function(d,m,y) {
                
                that = this;
                if (d=="" || m=="" || y=="") {
                    that.asDate = null;
                    that.$('.adate-ageInYears').text("")
                    that.unknownDay = true;
                    that.unknownMonth = true;
                    that.unknownYear = true;
                } else {
                    that.asDate = new Date(y=="NS"?1900:y,m=="NS"?5:m-1,d=="NS"?15:d);            
                    that.unknownDay = d == "NS";
                    that.unknownMonth = m == "NS";
                    that.unknownYear = y == "NS";
                    
                    var d = moment(that.asDate);
                    if (!d.isValid() || that.unknownYear) {
                        that.$('.adate-ageInYears').text()
                        return;
                    }
                    
                    // also update help text
                    var yD = moment().diff(d,"years");
                    d.add(yD,"years");
                    var mD = moment().diff(d,"months");
                    d.add(mD,"months");
                    var dD = moment().diff(d,"days");
                    var txt = "";
                    
                    if (yD!=0) {
                        if (that.unknownMonth || that.unknownDay) {
                            txt += "~";
                        }
                        txt += yD + " years, ";
                    }  
                    if (yD!=0 || mD!=0) {
                        txt += mD + " months and ";
                    }
                    if (yD!=0 || mD!=0 || dD!=0) {
                        txt += dD + " days ago.";
                    }            
                    that.$('.adate-ageInYears').text(txt)
                }
            },
            setSelects : function(strValue) {
                var that = this;
                // Updates the select boxes
                var d = "";
                var m = "";
                var y = "";
                if (strValue) {
                    var dmy = strValue.split(",");
                    console.debug(dmy);
                    if (dmy.length === 3) {
                        d = dmy[0].split(":")[1];
                        m = dmy[1].split(":")[1];
                        y = dmy[2].split(":")[1];
                        that.updateDateProps(d,m,y);
                    }
                } 
                console.debug("DAY:");
                console.debug(that.$('.adate-dayselect').length);
                console.debug($("#daypicker--isurvey0").find("option").length);
                that.$('.adate-dayselect').val(d);
                that.$('.adate-monthselect').val(m);
                that.$('.adate-yearselect').val(y);
            },
            modification: function(evt) {
                console.debug("MODIFICATION TRIGGERED!");
                var that = this;
                odkCommon.log('D',"prompts." + that.type + ".modification px: " + that.promptIdx);
                
                var newValue = null;
                var d = that.$('.adate-dayselect').val();
                var m = that.$('.adate-monthselect').val();
                var y = that.$('.adate-yearselect').val();
                newValue = "D:"+d+",M:"+m+",Y:"+y;
                that.updateDateProps(d,m,y);        
                console.debug(newValue);
                
                
                var ctxt = that.controller.newContext(evt, that.type + ".modification");
                that.controller.enqueueTriggeringContext($.extend({},ctxt,{success:function() {
                    odkCommon.log('D',"prompts." + that.type + ".modification: determine if reRendering ", "px: " + that.promptIdx);
                    var ref = that.getValue();
                    console.debug("Getvalue ref:");
                    console.debug(ref);
                    if ( ref === null || ref === undefined ) {
                        rerender = ( newValue !== null && newValue !== undefined );
                    } else if ( newValue === null || newValue === undefined ) {
                        rerender = ( ref !== null && ref !== undefined );
                    } else {
                        rerender = !(that.sameValue(ref, newValue));
                    }
    
                    var renderContext = that.renderContext;
                    if ( newValue === undefined || newValue === null ) {
                        renderContext.value = '';
                    } else {
                        renderContext.value = newValue;
                    }
    
                    // track original value
                    var originalValue = ref;
                    console.debug("Setting value to: " + newValue);
                    //that.setValueDeferredChange(newValue);
                    that.setValueAndValidate(newValue);
                    renderContext.invalid = !that.validateValue();
                    if ( renderContext.invalid ) {
                        newValue = originalValue;
                        //that.setValueDeferredChange(originalValue);
                        that.setValueAndValidate(originalValue);
                    }
    
                    // We are now done with this
                    ctxt.success();
                },
                failure:function(m) {
                    ctxt.log('D',"prompts." + that.type + ".modification -- prior event terminated with an error -- aborting!", "px: " + that.promptIdx);
                    ctxt.failure(m);
                }}));
                
            },
            getValue: function() {
                if (!this.name) {
                    console.error("prompts.adate.getValue: Cannot get value of prompt with no name. px: " + this.promptIdx);
                    throw new Error("Cannot get value of prompt with no name.");
                }
                var value = database.getDataValue(this.name);
                console.debug("DBVALUE:");
                console.debug(value);
                if (value === null || value === undefined) {
                return null;
                }
                
                return value;
            }
        });
    
        var custom_date = promptTypes.datetime.extend({
            type: "date",
            showTime: false,
            timeTemplate: "DD / MM / YYYY"
        });
    
        var async_assign = promptTypes.base.extend({
            type: "async_assign",
            debug: false,
            valid: true,
            templatePath: '../config/tables/QPS/forms/inscricao/templates/async_assign.handlebars',
            _cachedSelection: null,
            getLinkedTableId: function() {
                var queryDefn = opendatakit.getQueriesDefinition(this.values_list);
                if ( queryDefn != null )
                {
                    if ( queryDefn.linked_table_id == null ) {
                        return queryDefn.linked_form_id;
                    } else {
                        return queryDefn.linked_table_id;
                    }
                } else {
                    odkCommon.log('E',"query definiton is null for " + this.type + " in getLinkedTableId");
                    return null;
                }
            },
            getLinkedFormId: function() {
                var queryDefn = opendatakit.getQueriesDefinition(this.values_list);
                if ( queryDefn != null )
                {
                    return queryDefn.linked_form_id;
                } else {
                    odkCommon.log('E',"query definiton is null for " + this.type + " in getLinkedFormId");
                    return null;
                }
            },
            getLinkedFieldName: function() {
                var queryDefn = opendatakit.getQueriesDefinition(this.values_list);
                if ( queryDefn != null )
                {
                    return queryDefn.fieldName;
                } else {
                    odkCommon.log('E',"query definiton is null for " + this.type + " in getLinkedFieldName");
                    return null;
                }
            },
            getFormPath: function() {
                if ( this.getLinkedFormId() === "framework" ) {
                    return '../config/assets/framework/forms/framework/';
                } else {
                    return '../config/tables/' + this.getLinkedTableId() + '/forms/' + this.getLinkedFormId() + '/';
                }
            },
            convertSelection: function(linkedMdl) {
                var queryDefn = opendatakit.getQueriesDefinition(this.values_list);
                var that = this;
                if ( queryDefn.selection == null || queryDefn.selection.length === 0 ) {
                    return null;
                }
                if ( that._cachedSelection != null ) {
                    return that._cachedSelection;
                }
                that._cachedSelection = database.convertSelectionString(linkedMdl, queryDefn.selection);
                return that._cachedSelection;
            },
            _linkedCachedMdl: null,
            _linkedCachedInstanceName: null,
            getLinkedInstanceName: function() {
                return this._linkedCachedInstanceName;
            },
            getLinkedMdl: function(ctxt) {
                var that = this;
                if ( that._linkedCachedMdl != null ) {
                    ctxt.success(that._linkedCachedMdl);
                    return;
                }
                var filePath = that.getFormPath() + 'formDef.json';
                opendatakit.readFormDefFile($.extend({},ctxt,{success:function(formDef) {
                    var ino = opendatakit.getSettingObject(formDef, 'instance_name');
                    if ( ino !== null ) {
                        that._linkedCachedInstanceName = ino.value;
                    } else {
                        that._linkedCachedInstanceName = null;
                    }
                    database.readTableDefinition($.extend({}, ctxt, {success:function(tlo) {
                        ctxt.log('D',"prompts." + that.type +
                            'getLinkedMdl.readTableDefinition.success', "px: " + that.promptIdx );
                        that._linkedCachedMdl = tlo;
                        ctxt.success(tlo);
                    }}), formDef, that.getLinkedTableId(), filePath);
                }}), filePath );
            },
            choice_filter: function(){ return true; },
            configureRenderContext: function(ctxt) {
                var that = this;
                var queryDefn = opendatakit.getQueriesDefinition(this.values_list);
                ctxt.log('D',"prompts." + that.type + ".configureRenderContext", "px: " + that.promptIdx);
                that.getLinkedMdl($.extend({},ctxt,{success:function(linkedMdl) {
                    var dbTableName = linkedMdl.table_id;
                    var selString = that.convertSelection(linkedMdl);
                    var selArgs = queryDefn.selectionArgs();
                    var displayElementName = that.getLinkedFieldName();
                    ctxt.log('D',"prompts." + that.type + ".configureRenderContext.before.get_linked_instances", "px: " + that.promptIdx);
                    database.get_linked_instances($.extend({},ctxt,{success:function(instanceList) {
                        ctxt.log('D',"prompts." + that.type + ".configureRenderContext.success.get_linked_instances", "px: " + that.promptIdx);
                        var filteredInstanceList = _.filter(instanceList, function(instance) {
                            return that.choice_filter(instance);
                        });
                        instanceList = filteredInstanceList;
                        // get the value we are aggregating
                        var valueList = _.map(instanceList, function(instance) {
                            return instance['display_field'];
                            });
                        // discard any nulls or undefineds
                        valueList = _.filter(valueList, function(value) {
                            return value !== null && value !== undefined;
                        });
    
                        var aggValue;
                        if ( valueList.length === 0 ) {
                            // set aggValue to null
                            aggValue = null;
                            if ( that.type === "async_assign_total" ) {
                                aggValue = 0.0;
                            } else if ( that.type === "async_assign_count" ) {
                                aggValue = 0;
                            }
                        } else {
                            if ( that.type === "async_assign_max" ) {
                                aggValue = _.max(valueList);
                            } else if ( that.type === "async_assign_min" ) {
                                aggValue = _.min(valueList);
                            } else if ( that.type === "async_assign_avg" ) {
                                var sum = _.reduce(valueList, function(memo, value) { return memo + value; }, 0.0);
                                aggValue = sum / valueList.length;
                            } else if ( that.type === "async_assign_sum"  || that.type === "async_assign_total" ) {
                                var sum = _.reduce(valueList, function(memo, value) { return memo + value; }, 0.0);
                                aggValue = sum;
                            } else if ( that.type === "async_assign_count" ) {
                                aggValue = valueList.length;
        } else if (that.type === "async_assign_num_value" || that.type === "async_assign_text_value" || that.type === "async_assign_date") {
                                aggValue = _.last(valueList);
                            } else {
                                ctxt.log('E',"prompts." + that.type + ".configureRenderContext.unrecognizedPromptType", "px: " + that.promptIdx);
                                aggValue = null;
                            }
                        }
    
                        that.setValueDeferredChange(aggValue);
                        that.renderContext.type = that.type;
                        that.renderContext.valueList = JSON.stringify(valueList);
                        that.renderContext.aggValue = (aggValue === null) ? "null" : ((aggValue === undefined) ? "undefined" : aggValue);
    
                        ctxt.log('D',"prompts." + that.type + ".configureRenderContext.success.get_linked_instances.success", "px: " + that.promptIdx + " instanceList: " + instanceList.length);
                        ctxt.success();
                    }}), dbTableName, selString, selArgs, displayElementName, null);
                }}));
            }
        });
    
        return {
            "adate" : adate,
            "async_assign" : async_assign,
            "custom_date" : custom_date,
            "select_person": select_person,
            "ranking": rank_persons,
            "async_assign_num_value" : async_assign.extend({type: "async_assign_num_value",datatype: "number"}),
            "async_assign_text_value" : async_assign.extend({type: "async_assign_text_value",datatype: "string"}),
            "async_assign_max" : async_assign.extend({type: "async_assign_max",datatype: "number"}),
            "async_assign_min" : async_assign.extend({type: "async_assign_min",datatype: "number"}),
            "async_assign_avg" : async_assign.extend({type: "async_assign_avg",datatype: "number"}),
            "async_assign_sum" : async_assign.extend({type: "async_assign_sum",datatype: "number"}),
            "async_assign_total" : async_assign.extend({type: "async_assign_total",datatype: "number"}),
            "async_assign_count" : async_assign.extend({type: "async_assign_count",datatype: "integer"}),
            "async_assign_date" : async_assign.extend({type: "async_assign_date",datatype: "date"})
        }
    });